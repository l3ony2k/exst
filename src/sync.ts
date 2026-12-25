import { SOURCES } from './sources/index.ts';
import { overview, save } from './store.ts';
import type { Secrets, Source } from './types.ts';

const MINUTE = 60_000;
const LONGEST_WAIT = 12 * 60;

/** Waits twice as long after every failure in a row, up to half a day. */
export const wait = (every: number, fails: number) => Math.min(every * 2 ** fails, Math.max(every, LONGEST_WAIT)) * MINUTE;

/**
 * Visits the one source that has waited longest past its time, or none.
 * One at a time keeps each run inside the free plan's 10 ms of CPU.
 */
export async function syncNext(db: D1Database, secrets: Secrets, now = Date.now(), sources: Source[] = SOURCES) {
  const { results } = await db
    .prepare('SELECT id, due, fails, state FROM sources LEFT JOIN rounds ON source = id')
    .all<{ id: string; due: number; fails: number; state: string | null }>();
  const state = new Map(results.map((r) => [r.id, r]));
  const source = sources
    .filter((s) => (state.get(s.id)?.due ?? 0) <= now)
    .sort((a, b) => (state.get(a.id)?.due ?? 0) - (state.get(b.id)?.due ?? 0))[0];
  if (!source) return null;

  // Move the next visit first, so that a run that is cut short does not repeat at once.
  const fails = state.get(source.id)?.fails ?? 0;
  await db
    .prepare('INSERT INTO sources (id, due) VALUES (?1, ?2) ON CONFLICT (id) DO UPDATE SET due = ?2')
    .bind(source.id, now + wait(source.every, fails + 1))
    .run();
  try {
    const left = state.get(source.id)?.state;
    const changed = await save(db, source.id, await source.pull(secrets, left ? JSON.parse(left) : undefined), now);
    await db
      .prepare('UPDATE sources SET due = ?, ok_at = ?, fails = 0, note = NULL WHERE id = ?')
      .bind(now + wait(source.every, 0), now, source.id)
      .run();
    // Counted again here, if anything changed, so that no reader has to wait for it
    await overview(db);
    return { source: source.id, changed };
  } catch (error) {
    const note = error instanceof Error ? error.message : String(error);
    await db.prepare('UPDATE sources SET fails = fails + 1, note = ? WHERE id = ?').bind(note.slice(0, 200), source.id).run();
    return { source: source.id, error: note };
  }
}
