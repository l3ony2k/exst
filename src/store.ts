import { dayOfMusic } from './sources/music.ts';
import type { Entry, Listen, Pull, SourceId } from './types.ts';

const DAY = 86_400_000;
/** Days are cut at midnight in UTC+8, all year: no summer time to think about. */
const OFFSET = 8 * 3_600_000;
export const dayOf = (at: number) => new Date(at + OFFSET).toISOString().slice(0, 10);
const startOf = (day: string) => Date.parse(day) - OFFSET;

/** The first deletion check only counts; the second one empties the entry. */
const CHECKS_BEFORE_GONE = 2;

/**
 * Finds the first post of every own reply. `known(id)` looks up entries that are already
 * stored: the id of their thread, null when they start one, undefined when not stored.
 * A reply whose chain does not lead to a stored first post is left out.
 */
export function withThreads(
  entries: Entry[],
  known: (id: string) => string | null | undefined,
): { entry: Entry; thread: string | null }[] {
  const here = new Map(entries.map((e) => [e.id, e]));
  const rootOf = (id: string, seen = new Set<string>()): string | undefined => {
    if (seen.has(id)) return undefined;
    seen.add(id);
    const entry = here.get(id);
    if (entry) return entry.parent ? rootOf(entry.parent, seen) : id;
    const stored = known(id);
    return stored === undefined ? undefined : (stored ?? id);
  };
  const out: { entry: Entry; thread: string | null }[] = [];
  for (const entry of entries) {
    const thread = entry.parent ? rootOf(entry.parent) : null;
    if (thread !== undefined) out.push({ entry, thread });
  }
  return out;
}

const UPSERT = `INSERT INTO entries (id, source, at, day, thread, body, updated) VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (id) DO UPDATE SET at = excluded.at, day = excluded.day, thread = excluded.thread,
    body = excluded.body, updated = excluded.updated, missing = 0, gone = 0`;

/** Saves one visit. Only writes what changed. Returns how many entries did. */
export async function save(db: D1Database, source: SourceId, pull: Pull, now: number): Promise<number> {
  const entries = [...pull.entries, ...(await saveListens(db, pull.listens ?? []))];
  const ids = JSON.stringify([...new Set(entries.flatMap((e) => (e.parent ? [e.id, e.parent] : [e.id])))]);
  const [storedRows, heldRows] = await db.batch<{ id: string; thread: string | null; body: string; gone: number }>([
    db.prepare('SELECT id, thread, body, gone FROM entries WHERE id IN (SELECT value FROM json_each(?))').bind(ids),
    db.prepare('SELECT id FROM held WHERE id IN (SELECT value FROM json_each(?))').bind(ids),
  ]);
  const stored = new Map(storedRows!.results.map((r) => [r.id, r]));
  const held = new Set(heldRows!.results.map((r) => r.id));

  const visible = withThreads(entries.filter((e) => !held.has(e.id)), (id) => stored.get(id)?.thread);
  const writes = visible.flatMap(({ entry, thread }) => {
    const body = JSON.stringify(entry);
    const old = stored.get(entry.id);
    return old && !old.gone && old.body === body
      ? []
      : [db.prepare(UPSERT).bind(entry.id, entry.source, entry.at, dayOf(entry.at), thread, body, now)];
  });
  const changed = writes.length;

  if (pull.completeSince !== undefined) {
    const present = JSON.stringify([...visible.map((v) => v.entry.id), ...(pull.present ?? [])]);
    // The oldest moment itself is left out: another entry may share it.
    const absent = 'source = ?1 AND at > ?2 AND gone = 0 AND id NOT IN (SELECT value FROM json_each(?3))';
    writes.push(
      db.prepare('UPDATE entries SET missing = 0 WHERE missing > 0 AND gone = 0 AND id IN (SELECT value FROM json_each(?))').bind(present),
      db.prepare(`UPDATE entries SET missing = missing + 1 WHERE ${absent}`).bind(source, pull.completeSince, present),
      db.prepare(
        `UPDATE entries SET gone = 1, updated = ?1, body = json_object('id', id, 'source', source, 'at', at)
         WHERE source = ?2 AND gone = 0 AND missing >= ${CHECKS_BEFORE_GONE}`,
      ).bind(now, source),
    );
  }
  if (writes.length) {
    // A thread is shown whole in every month it touches, so all of those months are new now.
    const roots = JSON.stringify([...new Set(visible.map((v) => v.thread ?? v.entry.id))]);
    writes.push(
      db.prepare(
        `WITH roots AS (SELECT COALESCE(thread, id) AS id FROM entries WHERE source = ?1 AND updated = ?2
                        AND (gone = 1 OR COALESCE(thread, id) IN (SELECT value FROM json_each(?3))))
         UPDATE entries SET updated = ?2 WHERE updated <> ?2 AND (id IN (SELECT id FROM roots) OR thread IN (SELECT id FROM roots))`,
      ).bind(source, now, roots),
    );
    await db.batch(writes);
  }
  return changed;
}

/** Stores new plays and returns the days they belong to, counted again. */
async function saveListens(db: D1Database, listens: Listen[]): Promise<Entry[]> {
  if (!listens.length) return [];
  const added = await db
    .prepare(
      `INSERT OR IGNORE INTO listens (at, track, artist, url)
       SELECT value ->> 'at', value ->> 'track', value ->> 'artist', value ->> 'url' FROM json_each(?) WHERE true
       RETURNING at`,
    )
    .bind(JSON.stringify(listens))
    .all<{ at: number }>();
  const days = [...new Set(added.results.map((r) => dayOf(r.at)))];
  if (!days.length) return [];
  const rows = await db.batch<Listen>(
    days.map((day) =>
      db.prepare('SELECT at, track, artist, url FROM listens WHERE at >= ? AND at < ?').bind(startOf(day), startOf(day) + DAY)),
  );
  return days.map((day, i) => dayOfMusic(day, rows[i]!.results));
}

/** Said on a fold that has no words of its own. */
export const FOLD_NOTE = 'Folded by lok. Open to read.';

/**
 * Two statements: store the choice (null forgets it), then renew the months that show these entries.
 * `quote` turns a value into SQL text, as scripts run through a command line.
 */
export function foldSql(ids: string[], choice: { folded: boolean; note?: string } | null, now: number, quote: (v: string | null) => string): string {
  const list = ids.map(quote).join(', ');
  const roots = `(SELECT COALESCE(thread, id) FROM entries WHERE id IN (${list}))`;
  const rows = ids.map((id) => `(${quote(id)}, ${Number(choice?.folded)}, ${quote(choice?.note ?? null)})`).join(', ');
  return `${choice ? `INSERT OR REPLACE INTO folds (id, folded, note) VALUES ${rows}` : `DELETE FROM folds WHERE id IN (${list})`};
UPDATE entries SET updated = ${now} WHERE id IN ${roots} OR thread IN ${roots};`;
}

export interface Overview {
  /** Changes whenever anything on the site does. */
  version: number;
  /** Month to version: a month's address changes only when its content does. */
  months: Record<string, number>;
  /** Day to number of entries per source. */
  days: Record<string, Partial<Record<SourceId, number>>>;
}

export async function overview(db: D1Database): Promise<Overview> {
  const { results } = await db
    .prepare('SELECT day, source, COUNT(*) AS n, MAX(updated) AS updated FROM entries GROUP BY day, source ORDER BY day DESC')
    .all<{ day: string; source: SourceId; n: number; updated: number }>();
  const out: Overview = { version: 0, months: {}, days: {} };
  for (const { day, source, n, updated } of results) {
    const month = day.slice(0, 7);
    out.version = Math.max(out.version, updated);
    out.months[month] = Math.max(out.months[month] ?? 0, updated);
    (out.days[day] ??= {})[source] = n;
  }
  return out;
}

export type Shown = Partial<Omit<Entry, 'warning'>> & Pick<Entry, 'id' | 'source' | 'at'> & {
  day: string;
  thread?: string;
  gone?: true;
  /** Set when the entry is folded: the words to show until it is opened. On a first post it covers the thread. */
  fold?: string;
};

/** The entries of a month, newest first, plus the rest of any thread that touches it. */
export async function month(db: D1Database, name: string): Promise<Shown[]> {
  const { results } = await db
    .prepare(
      `WITH here AS (SELECT id, thread FROM entries WHERE day >= ?1 || '-01' AND day <= ?1 || '-31'),
            roots AS (SELECT DISTINCT thread AS id FROM here WHERE thread IS NOT NULL)
       SELECT day, thread, gone, body, folded, note FROM entries LEFT JOIN folds USING (id)
       WHERE id IN (SELECT id FROM here) OR id IN (SELECT id FROM roots)
          OR thread IN (SELECT id FROM roots) OR thread IN (SELECT id FROM here)
       ORDER BY at DESC`,
    )
    .bind(name)
    .all<{ day: string; thread: string | null; gone: number; body: string; folded: number | null; note: string | null }>();
  return results.map((r) => {
    const { warning, ...entry } = JSON.parse(r.body) as Entry;
    // A choice made here wins over the content warning at the source.
    const folded = !r.gone && (r.folded ?? (warning ? 1 : 0));
    return {
      ...entry,
      day: r.day,
      ...(r.thread && { thread: r.thread }),
      ...(r.gone && { gone: true as const }),
      ...(folded && { fold: r.note ?? warning ?? FOLD_NOTE }),
    };
  });
}
