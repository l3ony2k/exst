// Slow, resumable, read-only download of old entries into .import/ (never committed).
//   node scripts/backfill.mjs [source ...]
// One request at a time per site, with a pause between them. A 429 or any error
// stops that source; running the script again carries on from the last saved page.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

process.loadEnvFile(new URL('../.env', import.meta.url));
const env = process.env;
const DIR = new URL('../.import/', import.meta.url);
mkdirSync(DIR, { recursive: true });

const UA = 'Mozilla/5.0 (compatible; personal-feed-importer/1.0)';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const file = (name) => new URL(name, DIR);

async function get(url, token) {
  const headers = { 'User-Agent': UA, Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(90_000) });
  if (!res.ok) {
    const wait = res.headers.get('retry-after');
    throw new Error(`HTTP ${res.status}${wait ? `, retry after ${wait}` : ''}`);
  }
  return { body: await res.json(), headers: res.headers };
}

/** Runs `step(cursor)` until it returns no `next`, saving after every page. */
async function crawl(name, step, pause = 3000) {
  const stateFile = file(`${name}.state.json`);
  const state = existsSync(stateFile)
    ? JSON.parse(readFileSync(stateFile, 'utf8'))
    : { cursor: null, pages: 0, kept: 0, dropped: {}, done: false };
  while (!state.done) {
    const { items, dropped = [], next } = await step(state.cursor);
    if (items.length) {
      appendFileSync(file(`${name}.jsonl`), items.map((i) => JSON.stringify(i) + '\n').join(''));
    }
    for (const why of dropped) state.dropped[why] = (state.dropped[why] ?? 0) + 1;
    state.pages += 1;
    state.kept += items.length;
    if (next != null && next === state.cursor) throw new Error('cursor did not move');
    state.cursor = next ?? state.cursor;
    state.done = next == null;
    writeFileSync(stateFile, JSON.stringify(state));
    if (!state.done) await sleep(pause + Math.random() * 2000);
  }
  return state;
}

/** Splits a page by `why(item)`: a reason to drop it, or nothing to keep it. */
function sift(list, why) {
  const items = [];
  const dropped = [];
  for (const item of list) {
    const reason = why(item);
    if (reason) dropped.push(reason);
    else items.push(item);
  }
  return { items, dropped };
}

const SOURCES = {
  async fediverse() {
    const base = 'https://rex.cat/api/v1/accounts';
    const token = env.FEDI_ACCESS_TOKEN;
    const { body: me } = await get(`${base}/verify_credentials`, token);
    return crawl('fediverse', async (cursor) => {
      const url = `${base}/${me.id}/statuses?limit=40&exclude_reblogs=true${cursor ? `&max_id=${cursor}` : ''}`;
      const { body } = await get(url, token);
      // Followers-only posts and direct messages never reach the disk. Unlisted ones
      // are kept for review only: the import leaves them out unless they are approved.
      const page = sift(body, (s) => {
        if (s.reblog) return 'boost';
        if (s.visibility !== 'public' && s.visibility !== 'unlisted') return s.visibility;
        if (s.local_only) return 'local only';
        if (s.in_reply_to_id && s.in_reply_to_account_id !== me.id) return 'reply';
      });
      return { ...page, next: body.length ? body.at(-1).id : null };
    });
  },

  bluesky() {
    return crawl('bluesky', async (cursor) => {
      const url = new URL('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed');
      url.search = new URLSearchParams({
        actor: 'lok.computer', limit: '100', filter: 'posts_with_replies', ...(cursor && { cursor }),
      });
      const { body } = await get(url);
      const page = sift(body.feed, (f) => {
        if (f.reason?.$type?.endsWith('reasonRepost')) return 'repost';
        const reply = f.post.record.reply;
        const own = (ref) => ref.uri.startsWith(`at://${f.post.author.did}/`);
        if (reply && !(own(reply.root) && own(reply.parent))) return 'reply';
      });
      return { ...page, next: body.cursor };
    });
  },

  arena() {
    return crawl('arena', async (cursor) => {
      const page = cursor ?? 1;
      const { body } = await get(
        `https://api.are.na/v3/channels/journaling-and-healing/contents?per=50&page=${page}`,
        env.ARENA_ACCESS_TOKEN,
      );
      if (!Array.isArray(body.data) || !body.meta) throw new Error(`unexpected shape: ${Object.keys(body)}`);
      return { items: body.data, next: body.meta.has_more_pages ? page + 1 : null };
    });
  },

  async neodb() {
    const token = env.NEODB_ACCESS_TOKEN;
    const total = {};
    for (const shelf of ['complete', 'progress', 'wishlist', 'dropped', 'review']) {
      const path = shelf === 'review' ? 'me/review/' : `me/shelf/${shelf}`;
      total[shelf] = await crawl(`neodb-${shelf}`, async (cursor) => {
        const page = cursor ?? 1;
        const { body } = await get(`https://neodb.social/api/${path}?page=${page}`, token);
        const kept = sift(body.data, (m) => (m.visibility === 0 ? null : 'not public'));
        return { ...kept, next: page < body.pages ? page + 1 : null };
      });
      await sleep(3000);
    }
    return total;
  },

  listenbrainz() {
    return crawl('listenbrainz', async (cursor) => {
      const { body } = await get(
        `https://api.listenbrainz.org/1/user/lok/listens?count=1000${cursor ? `&max_ts=${cursor}` : ''}`,
      );
      const { listens } = body.payload;
      return { items: listens, next: listens.length ? listens.at(-1).listened_at : null };
    });
  },
};

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(SOURCES);
await Promise.all(names.map(async (name) => {
  try {
    console.log(name, 'done', JSON.stringify(await SOURCES[name]()));
  } catch (error) {
    console.log(name, 'STOPPED:', error.message);
    process.exitCode = 1;
  }
}));
