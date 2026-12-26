import { get } from './http.ts';
import { pictureOf } from './sources/atom.ts';
import { coverOf, dayOfMusic } from './sources/music.ts';
import { DAY, dayOf, OFFSET, PILE, toNum } from './days.ts';
import { SRC } from './view/render.ts';
import type { Entry, Listen, Overview, Pull, Row, Shown, SourceId } from './types.ts';

/** An own reply that comes later than this gets a line of its own. */
const PAUSE = DAY;
const startOf = (day: string) => Date.parse(day) - OFFSET;

/** The first deletion check only counts; the second one empties the entry. */
const CHECKS_BEFORE_GONE = 2;

/**
 * Finds the first post of every own reply. `known(id)` looks up entries that are already
 * stored: the id of their thread, null when they start one, undefined when not stored.
 * A reply whose chain does not lead to a stored first post is left out, unless it is stored
 * itself: then it was let in by hand and stands alone.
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
    const root = entry && (entry.parent ? rootOf(entry.parent, seen) : id);
    if (root !== undefined) return root;
    const stored = known(id);
    return stored === undefined ? undefined : (stored ?? id);
  };
  const out: { entry: Entry; thread: string | null }[] = [];
  for (const entry of entries) {
    const root = rootOf(entry.id);
    if (root !== undefined) out.push({ entry, thread: root === entry.id ? null : root });
  }
  return out;
}

const EMPTY = `UPDATE entries SET gone = 1, updated = ?1, body = json_object('id', id, 'source', source, 'at', at)
  WHERE source = ?2 AND gone = 0 AND missing >= ${CHECKS_BEFORE_GONE}`;
const UPSERT = `INSERT INTO entries (id, source, at, day, thread, body, updated) VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (id) DO UPDATE SET at = excluded.at, day = excluded.day, thread = excluded.thread,
    body = excluded.body, updated = excluded.updated, missing = 0, gone = 0`;

/** Saves one visit. Only writes what changed. Returns how many entries did. */
export async function save(db: D1Database, source: SourceId, pull: Pull, now: number): Promise<number> {
  const entries = [...(await withPictures(db, pull.entries)), ...(await saveListens(db, pull.listens ?? []))];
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
  if (pull.state !== undefined) {
    writes.push(db.prepare('INSERT OR REPLACE INTO rounds (source, state) VALUES (?, ?)').bind(source, JSON.stringify(pull.state)));
  }

  if (pull.completeSince !== undefined) {
    const ids = [...visible.map((v) => v.entry.id), ...(pull.present ?? [])];
    writes.push(...(await between(db, source, { from: pull.completeSince, to: Number.MAX_SAFE_INTEGER, ids }, now)));
  }
  if (pull.past) writes.push(...(await between(db, source, pull.past, now)));
  if (pull.all) writes.push(...(await lookedThrough(db, source, pull.all, now)));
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

/**
 * Counts what should be between two moments and was not found, and empties what was not found the last time either.
 * The moments themselves are left out: another entry may share them.
 */
async function between(db: D1Database, source: SourceId, { from, to, ids }: NonNullable<Pull['past']>, now: number): Promise<D1PreparedStatement[]> {
  const there = JSON.stringify(ids);
  const range = 'source = ?1 AND at > ?2 AND at < ?3 AND gone = 0';
  const absent = `${range} AND id NOT IN (SELECT value FROM json_each(?4))`;
  const lost = (await db.prepare(`SELECT COUNT(*) AS n FROM entries WHERE ${absent}`).bind(source, from, to, there).first<{ n: number }>())!.n;
  // More gone than left, and many: a fault over there, not a choice
  if (lost > Math.max(10, ids.length)) {
    console.warn(`${source}: ${lost} not found, left as they are`);
    return [];
  }
  return [
    db.prepare('UPDATE entries SET missing = 0 WHERE missing > 0 AND gone = 0 AND id IN (SELECT value FROM json_each(?))').bind(there),
    db.prepare(`UPDATE entries SET missing = missing + 1 WHERE ${absent}`).bind(source, from, to, there),
    db.prepare(`${EMPTY} AND at > ?3 AND at < ?4`).bind(now, source, from, to),
  ];
}

/** After a look through everything: counts what was not there, and empties what was not there the last time either. */
async function lookedThrough(db: D1Database, source: SourceId, { since, ids }: NonNullable<Pull['all']>, now: number): Promise<D1PreparedStatement[]> {
  const { results } = await db
    .prepare('SELECT id, missing FROM entries WHERE source = ? AND at < ? AND gone = 0')
    .bind(source, since)
    .all<{ id: string; missing: number }>();
  const there = new Set(ids);
  const absent = results.filter((r) => !there.has(r.id.split(':', 2).join(':')));
  // So much at once is a fault over there, not a choice
  if (absent.length > Math.max(10, results.length / 10)) {
    console.warn(`${source}: ${absent.length} of ${results.length} not found, left as they are`);
    return [];
  }
  const list = JSON.stringify(absent.map((r) => r.id));
  return [
    db.prepare('UPDATE entries SET missing = 0 WHERE source = ?1 AND at < ?2 AND missing > 0 AND gone = 0 AND id NOT IN (SELECT value FROM json_each(?3))').bind(source, since, list),
    db.prepare('UPDATE entries SET missing = missing + 1 WHERE id IN (SELECT value FROM json_each(?))').bind(list),
    db.prepare(`${EMPTY} AND id IN (SELECT value FROM json_each(?3))`).bind(now, source, list),
  ];
}

/** Pictures by id, and which of them are new. Those not known yet are looked up, a few per visit; one that fails waits for the next visit. */
async function covers(db: D1Database, ids: string[], find: (id: string) => Promise<string>): Promise<{ found: Map<string, string>; fresh: Set<string> }> {
  const fresh = new Set<string>();
  if (!ids.length) return { found: new Map(), fresh };
  const { results } = await db
    .prepare('SELECT DISTINCT value AS id, image FROM json_each(?) LEFT JOIN covers ON covers.id = value')
    .bind(JSON.stringify(ids))
    .all<{ id: string; image: string | null }>();
  const found = new Map(results.flatMap((r) => (r.image === null ? [] : [[r.id, r.image]])));
  for (const { id } of results.filter((r) => r.image === null).slice(0, 5)) {
    try {
      found.set(id, await find(id));
      await db.prepare('INSERT OR IGNORE INTO covers (id, image) VALUES (?, ?)').bind(id, found.get(id)!).run();
      fresh.add(id);
    } catch { /* one that is gone must not hold up the others */ }
  }
  return { found, fresh };
}
/** The feed of the blog has no pictures; the posts themselves name one. */
async function withPictures(db: D1Database, entries: Entry[]): Promise<Entry[]> {
  const posts = entries.filter((e) => e.source === 'blog');
  const { found: known } = await covers(db, posts.map((e) => e.url), async (url) => pictureOf(await (await get(url)).text()));
  return entries.map((e) => (e.source === 'blog' && known.get(e.url) ? { ...e, card: { url: e.url, image: known.get(e.url) } } : e));
}

/** Stores new plays and returns the days they belong to, counted again. So are days whose covers were found only now. */
async function saveListens(db: D1Database, listens: Listen[]): Promise<Entry[]> {
  if (!listens.length) return [];
  const added = await db
    .prepare(
      `INSERT OR IGNORE INTO listens (at, track, artist, url, album)
       SELECT value ->> 'at', value ->> 'track', value ->> 'artist', value ->> 'url', value ->> 'album' FROM json_each(?) WHERE true
       RETURNING at`,
    )
    .bind(JSON.stringify(listens))
    .all<{ at: number }>();
  const { fresh } = await covers(db, listens.flatMap((l) => l.album ?? []), coverOf);
  const days = [...new Set([...added.results, ...listens.filter((l) => l.album && fresh.has(l.album))].map((r) => dayOf(r.at)))];
  if (!days.length) return [];
  const rows = await db.batch<Listen>(
    days.map((day) =>
      db.prepare('SELECT at, track, artist, url, image AS cover FROM listens LEFT JOIN covers ON covers.id = album WHERE at >= ? AND at < ?').bind(startOf(day), startOf(day) + DAY)),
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

/** Raise this when the same entries give other rows than before, so that copies kept by browsers are not used. */
const SHAPE = 1;

/** The version of a month or of everything, from the moment of its last change. */
export const versionOf = (updated: number | null | undefined) => (updated ? updated + SHAPE : 0);

/** The overview, counted again only after something changed. */
export async function overview(db: D1Database): Promise<Overview> {
  const [latest, kept, sources] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT MAX(updated) AS version FROM entries'),
    db.prepare('SELECT version, body FROM summary'),
    db.prepare('SELECT id, ok_at FROM sources WHERE ok_at IS NOT NULL'),
  ]);
  const checked = Object.fromEntries(sources!.results.map((r) => [r.id, r.ok_at])) as Overview['checked'];
  const version = versionOf(latest!.results[0]?.version as number | null);
  const row = kept!.results[0];
  if (row && row.version === version) return { ...(JSON.parse(row.body as string) as Overview), checked };
  const fresh = await count(db, version);
  await db.prepare('INSERT OR REPLACE INTO summary (id, version, body) VALUES (1, ?, ?)').bind(version, JSON.stringify(fresh)).run();
  return { ...fresh, checked };
}

async function count(db: D1Database, version: number): Promise<Overview> {
  // One trace is one line on the site: a thread counts again only when it goes on after a pause.
  const { results } = await db
    .prepare(
      `WITH all_parts AS (
         SELECT day, source, updated, at - LAG(at) OVER (PARTITION BY COALESCE(thread, id) ORDER BY at, id) AS pause,
                CASE WHEN source = 'music' THEN body -> 'music' ->> 'plays' END AS plays
         FROM entries)
       SELECT day, source, SUM(pause IS NULL OR pause > ${PAUSE}) AS n, MAX(plays) AS plays, MAX(updated) AS updated
       FROM all_parts GROUP BY day, source ORDER BY day`,
    )
    .all<{ day: string; source: SourceId; n: number; plays: number | null; updated: number }>();
  const start = results[0]?.day ?? dayOf(version);
  const out: Overview = { version, start, months: {}, days: {}, checked: {} };
  const last: Partial<Record<SourceId, number>> = {};
  for (const r of results) {
    const month = r.day.slice(0, 7);
    out.months[month] = Math.max(out.months[month] ?? 0, versionOf(r.updated));
    if (!r.n) continue;
    const at = toNum(r.day) - toNum(start);
    (out.days[r.source] ??= []).push(at - (last[r.source] ?? 0), r.plays ?? r.n);
    last[r.source] = at;
  }
  return out;
}

const IN_MONTH = "day >= ?1 || '-01' AND day <= ?1 || '-31'";
/** The entries of a month, newest first, plus the rest of any thread that touches it. */
const MONTH = `WITH here AS (SELECT id, thread FROM entries WHERE ${IN_MONTH}),
      roots AS (SELECT DISTINCT thread AS id FROM here WHERE thread IS NOT NULL)
 SELECT day, thread, gone, body, folded, note FROM entries LEFT JOIN folds USING (id)
 WHERE id IN (SELECT id FROM here) OR id IN (SELECT id FROM roots)
    OR thread IN (SELECT id FROM roots) OR thread IN (SELECT id FROM here)
 ORDER BY at DESC`;
interface Stored { day: string; thread: string | null; gone: number; body: string; folded: number | null; note: string | null }

function shown(r: Stored): Shown {
  // `parent` may name a post that is kept out, so it does not leave the database
  const { warning, parent: _, ...entry } = JSON.parse(r.body) as Entry;
  // A choice made here wins over the content warning at the source.
  const words = warning ?? (entry.sensitive && entry.media ? 'Sensitive picture' : undefined);
  const folded = !r.gone && (r.folded ?? (words ? 1 : 0));
  return {
    ...entry,
    day: r.day,
    ...(r.thread && { thread: r.thread }),
    ...(r.gone && { gone: true as const }),
    ...(folded && { fold: r.note ?? words ?? FOLD_NOTE }),
  };
}

export async function month(db: D1Database, name: string): Promise<Shown[]> {
  return (await db.prepare(MONTH).bind(name).all<Stored>()).results.map(shown);
}

/** The lines of several months, asked for in one go. */
export async function rowsOf(db: D1Database, names: string[]): Promise<Row[][]> {
  if (!names.length) return [];
  const got = await db.batch<Stored>(names.map((name) => db.prepare(MONTH).bind(name)));
  return got.map((g, i) => toRows(g.results.map(shown), names[i]!));
}

/** The lines of a month, and whether `v` is its version now: only then may the answer be kept for good. */
export async function monthAt(db: D1Database, name: string, v: string | null): Promise<{ rows: Row[]; current: boolean }> {
  const [entries, latest] = await db.batch<Record<string, unknown>>([
    db.prepare(MONTH).bind(name),
    db.prepare(`SELECT MAX(updated) AS version FROM entries WHERE ${IN_MONTH}`).bind(name),
  ]);
  const version = latest!.results[0]?.version as number | null;
  return {
    rows: toRows((entries!.results as unknown as Stored[]).map(shown), name),
    current: version !== null && v === String(versionOf(version)),
  };
}

/** The lines of a month, newest first. `entries` is what `month` returns. */
export function toRows(entries: Shown[], name: string): Row[] {
  const rows: Row[] = [];
  for (const group of Map.groupBy(entries, (e) => e.thread ?? e.id).values()) {
    const all = group.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    const heads = all.flatMap((e, i) => (!i || e.at - all[i - 1]!.at > PAUSE ? [i] : []));
    heads.forEach((from, k) => {
      const head = all[from]!;
      if (!head.day.startsWith(name)) return;
      const more = k ? (heads[k + 1] ?? all.length) - from - 1 : all.length - 1;
      const fold = all[0]!.fold ?? head.fold;
      rows.push({
        ...head,
        ...(fold && { fold }),
        ...(k && { later: true as const }),
        ...(more && { more }),
        ...(all.length > 1 && { parts: all }),
      });
    });
  }
  return piled(rows.sort((a, b) => b.at - a.at));
}

/** A day of bulk imports is one line that holds the others. */
function piled(rows: Row[]): Row[] {
  const groups = Map.groupBy(rows, (r) => `${r.source}:${r.day}`);
  return rows.flatMap((r) => {
    const key = `${r.source}:${r.day}`;
    const pile = groups.get(key)!;
    if (pile.length <= PILE) return [r];
    return r === pile[0] ? [{ id: `pile:${key}`, source: r.source, at: r.at, day: r.day, url: SRC[r.source].url, pile }] : [];
  });
}
