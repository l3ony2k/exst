// Turns .import/ into .import/import.sql, with the same code the Worker uses.
//   node scripts/import.ts            write the file and print the counts
//   node scripts/import.ts --local    also load it into the local database
//   node scripts/import.ts --remote   also load it into the real one, once: only while that has no entries
// Optional decisions, made by hand: .import/hold.json and .import/allow.json, lists of
// entry ids to keep out, and to let in: unlisted posts, and own replies whose first post
// stays out, which then stand alone. .import/fold.json maps ids to the words on their fold.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromBlock, type Block } from '../src/sources/arena.ts';
import { opening, parsePosts, pictureOf, parseStatuses } from '../src/sources/atom.ts';
import { fromFeedItem, type FeedItem } from '../src/sources/bluesky.ts';
import { fromStatus, type Status } from '../src/sources/fediverse.ts';
import { dayOfMusic, fromListen, type RawListen } from '../src/sources/music.ts';
import { fromMark, fromReview, type Mark, type Review } from '../src/sources/neodb.ts';
import { dayOf } from '../src/days.ts';
import { withThreads } from '../src/store.ts';
import { decode, plain } from '../src/text.ts';
import type { Entry, Listen } from '../src/types.ts';
import { batch, migrate, quote, run } from './d1.ts';

const DIR = join(import.meta.dirname, '../.import');
const read = (name: string) => readFileSync(join(DIR, name), 'utf8');
const lines = <T>(name: string): T[] => read(name).split('\n').filter(Boolean).map((l) => JSON.parse(l) as T);
const ids = (name: string) => new Set<string>(existsSync(join(DIR, name)) ? JSON.parse(read(name)) : []);
const hold = ids('hold.json');
const allow = ids('allow.json');
const folds = Object.entries<string | null>(existsSync(join(DIR, 'fold.json')) ? JSON.parse(read('fold.json')) : {});

// Fediverse. Posts a NeoDB mark sent there are left to NeoDB.
const statuses = [...new Map(lines<Status>('fediverse.jsonl').map((s) => [s.id, s])).values()];
const isMark = (e: Entry) =>
  /^(想看|看过|在看|想读|读过|在读|想听|听过|在听|想玩|玩过|在玩)/.test(e.text ?? '') && /neodb\.social\/|^..《/.test(e.text ?? '');
const fedi: Entry[] = [];
for (const s of statuses) {
  const e = fromStatus(s, ['public', 'unlisted']);
  if (!e || (s.visibility === 'unlisted' && !allow.has(e.id))) continue;
  if (isMark(e)) hold.add(e.id);
  fedi.push(e);
}

// Old Bluesky posts were copied to the Fediverse with slurp, to the second. The copy stays.
const copies = statuses.filter((s) => s.application?.name === 'slurp' && s.visibility === 'public').map((s) => Date.parse(s.created_at));
const bsky = lines<FeedItem>('bluesky.jsonl').map(fromFeedItem).filter((e) => e !== null);
let twins = 0;
for (const e of bsky) {
  if (copies.some((at) => Math.abs(at - e.at) < 2000)) {
    hold.add(e.id);
    twins += 1;
  }
}

const neodb = [
  ...['complete', 'progress', 'wishlist', 'dropped'].flatMap((s) => lines<Mark>(`neodb-${s}.jsonl`).map(fromMark)),
  ...lines<Review>('neodb-review.jsonl').map(fromReview),
].filter((e) => e !== null);

// The feed has the latest ten posts, the saved pages have them all.
const pictures: [string, string][] = [];
const posts = new Map(parsePosts(read('blog.atom')).map((e) => [e.id, e]));
for (const name of readdirSync(join(DIR, 'blog/'))) {
  const page = readFileSync(join(DIR, `blog/${name}`), 'utf8');
  const slug = name.replace('.html', '');
  const image = pictureOf(page);
  const url = `https://l3on.site/article/${slug}/`;
  const card = image ? { url, image } : undefined;
  pictures.push([url, image]);
  const known = posts.get(`blog:${slug}`);
  if (known) { known.card = card; continue; }
  const at = Date.parse(/<time datetime="([^"]+)"/.exec(page)?.[1] ?? '');
  const title = plain(/<main>[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/.exec(page)?.[1] ?? '');
  if (!at || !title) throw new Error(`cannot read blog page ${name}`);
  const text = decode(/<meta name="description" content="([^"]*)"/.exec(page)?.[1] ?? '');
  const start = opening(/<main>[\s\S]*<\/main>/.exec(page)?.[0] ?? '');
  posts.set(`blog:${slug}`, { id: `blog:${slug}`, source: 'blog', at, url, title, ...start, text: start.text ?? (text || undefined), card });
}

const covers: Record<string, string> = existsSync(join(DIR, 'covers.json')) ? JSON.parse(read('covers.json')) : {};
const listens = [...new Map(lines<RawListen>('listenbrainz.jsonl').map(fromListen).map((l) => ({ ...l, cover: covers[l.album ?? ''] })).map((l) => [`${l.at}\n${l.track}`, l])).values()];
const byDay = new Map<string, Listen[]>();
for (const l of listens) byDay.set(dayOf(l.at), [...(byDay.get(dayOf(l.at)) ?? []), l]);

const all = [
  ...fedi, ...bsky, ...neodb, ...lines<Block>('arena.jsonl').map(fromBlock).filter((e) => e !== null),
  ...parseStatuses(read('status.atom')), ...posts.values(), ...[...byDay].map(([day, l]) => dayOfMusic(day, l)),
];
const open = all.filter((e) => !hold.has(e.id));
const linked = new Set(withThreads(open, () => undefined).map((s) => s.entry.id));
for (const e of open) if (allow.has(e.id) && !linked.has(e.id)) delete e.parent;
const shown = withThreads(open, () => undefined);
const bad = shown.filter(({ entry: e }) => !Number.isFinite(e.at) || !e.url.startsWith('https://'));
const strayFolds = folds.filter(([id]) => !shown.some((s) => s.entry.id === id));
if (strayFolds.length) throw new Error(`folds without an entry: ${strayFolds.join(', ')}`);
if (bad.length) throw new Error(`bad entries: ${bad.map((b) => b.entry.id).join(', ')}`);

const now = Date.now();
/** Statements stay well under the 100 KB that D1 accepts. */
function insert(table: string, columns: string, rows: (string | number | null)[][]): string[] {
  const out: string[] = [];
  let values: string[] = [];
  let size = 0;
  const flush = () => {
    if (values.length) out.push(`INSERT OR REPLACE INTO ${table} (${columns}) VALUES\n${values.join(',\n')};`);
    values = [];
    size = 0;
  };
  for (const row of rows) {
    const value = `(${row.map(quote).join(', ')})`;
    const bytes = Buffer.byteLength(value);
    if (bytes > 90_000) throw new Error(`row too big: ${row[0]}`);
    if (size + bytes > 90_000) flush();
    values.push(value);
    size += bytes + 2;
  }
  flush();
  return out;
}
const sql = [
  ...insert('held', 'id', [...hold].map((id) => [id])),
  ...insert('folds', 'id, folded, note', folds.map(([id, note]) => [id, 1, note])),
  ...insert('entries', 'id, source, at, day, thread, body, updated',
    shown.map(({ entry: e, thread }) => [e.id, e.source, e.at, dayOf(e.at), thread, JSON.stringify(e), now])),
  ...insert('listens', 'at, track, artist, url, album', listens.map((l) => [l.at, l.track, l.artist, l.url, l.album ?? null])),
  ...insert('covers', 'id, image', [...Object.entries(covers), ...pictures]),
];
writeFileSync(join(DIR, 'import.sql'), sql.join('\n'));

const count = <T>(list: T[], key: (x: T) => string) => Object.fromEntries(Map.groupBy(list, key).entries().map(([k, v]) => [k, v.length]));
console.log('entries', shown.length, count(shown, (s) => s.entry.source));
console.log('own replies', count(shown.filter((s) => s.thread), (s) => s.entry.source), 'threads', new Set(shown.flatMap((s) => s.thread ?? [])).size);
console.log('replies left out, chain not own or not public', open.length - shown.length);
console.log('Bluesky copies left to the Fediverse', twins, '| held', hold.size, '| with media', shown.filter((s) => s.entry.media).length);
console.log('first day', shown.map((s) => dayOf(s.entry.at)).sort()[0], '| statements', sql.length, '| listens', listens.length);

if (process.argv.includes('--local') || process.argv.includes('--remote')) {
  const remote = process.argv.includes('--remote');
  migrate();
  // What the sync has found since must not be lost, and a second load would use up the day's free writes
  if (remote && run('SELECT COUNT(*) AS n FROM entries')[0]!.n !== 0) throw new Error('the real database has entries already');
  if (!remote) run('DELETE FROM entries; DELETE FROM listens; DELETE FROM covers; DELETE FROM held; DELETE FROM folds; DELETE FROM summary; DELETE FROM rounds; DELETE FROM sources;');
  // Starting the CLI is the slow part, so send as many statements at once as a command line can hold.
  let some: { sql: string }[] = [];
  let size = 0;
  const send = () => {
    if (some.length) batch(some);
    some = [];
    size = 0;
  };
  for (const statement of sql) {
    const bytes = Buffer.byteLength(JSON.stringify(statement));
    if (size + bytes > 600_000) send();
    some.push({ sql: statement });
    size += bytes;
  }
  send();
  console.log(`loaded into the ${remote ? 'real' : 'local'} database`);
}
