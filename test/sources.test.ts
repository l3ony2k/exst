import { expect, test, vi } from 'vitest';
import { fromBlock, type Block } from '../src/sources/arena.ts';
import { opening, parsePosts, parseStatuses, pictureOf } from '../src/sources/atom.ts';
import { fromFeedItem, fullText, type FeedItem } from '../src/sources/bluesky.ts';
import { fromStatus, type Status } from '../src/sources/fediverse.ts';
import { dayOfMusic, music } from '../src/sources/music.ts';
import { fromMark } from '../src/sources/neodb.ts';
import { plain } from '../src/text.ts';
import type { Secrets } from '../src/types.ts';

const status = (over: Partial<Status> = {}): Status => ({
  id: '1', created_at: '2026-01-02T03:04:05Z', url: 'https://f.example/1', visibility: 'public', content: '<p>hi</p>',
  reblog: null, sensitive: false, spoiler_text: '', in_reply_to_id: null, in_reply_to_account_id: null,
  account: { id: 'me' }, media_attachments: [], ...over,
});

test('plain text keeps full links, mention names and line breaks', () => {
  expect(plain('<p>a &amp; b<br>c <a href="https://x.example/long?a=1&amp;b=2">x.exam…</a></p><p><a href="https://y">@<span>you</span></a></p>'))
    .toBe('a & b\nc https://x.example/long?a=1&b=2\n\n@you');
});

test('Fediverse: only public originals and own replies', () => {
  expect(fromStatus(status())?.text).toBe('hi');
  expect(fromStatus(status({ replies_count: 2, reblogs_count: 0, favourites_count: 3 }))?.counts).toEqual({ replies: 2, likes: 3 });
  expect(fromStatus(status({ replies_count: 0 }))?.counts).toBeUndefined();
  for (const visibility of ['unlisted', 'private', 'direct']) expect(fromStatus(status({ visibility }))).toBeNull();
  expect(fromStatus(status({ reblog: {} }))).toBeNull();
  expect(fromStatus(status({ local_only: true }))).toBeNull();
  expect(fromStatus(status({ application: { name: 'EchoFeed' } }))).toBeNull();
  expect(fromStatus(status({ in_reply_to_id: '0', in_reply_to_account_id: 'you' }))).toBeNull();
  expect(fromStatus(status({ in_reply_to_id: '0', in_reply_to_account_id: 'me' }))?.parent).toBe('fediverse:0');
});

const post = (over: Partial<FeedItem['post']['record']> = {}): FeedItem => ({
  post: { uri: 'at://did:me/app.bsky.feed.post/k', author: { did: 'did:me' }, record: { createdAt: '2026-01-02T03:04:05Z', text: 'hi', ...over } },
});
const ref = (did: string) => ({ uri: `at://${did}/app.bsky.feed.post/r` });

test('Bluesky: shortened links are restored by byte offset', () => {
  const text = '看 a.example/lon... 好';
  expect(fullText({ createdAt: '', text, facets: [{ index: { byteStart: 4, byteEnd: 20 }, features: [{ $type: 'link', uri: 'https://a.example/longer' }] }] }))
    .toBe('看 https://a.example/longer 好');
});

test('Bluesky: replies only when the whole chain is own', () => {
  expect(fromFeedItem(post({ reply: { root: ref('did:me'), parent: ref('did:me') } }))?.parent).toBe('bluesky:r');
  expect(fromFeedItem(post({ reply: { root: ref('did:you'), parent: ref('did:me') } }))).toBeNull();
  expect(fromFeedItem({ ...post(), reason: { $type: 'app.bsky.feed.defs#reasonRepost' } })).toBeNull();
});

test('NeoDB: private marks stay out, each shelf is its own trace', () => {
  const mark = { shelf_type: 'complete', visibility: 0, created_time: '2026-01-02T03:04:05Z', rating_grade: 8, item: { uuid: 'u', id: 'https://n/u', category: 'movie', display_title: 'T' } };
  expect(fromMark(mark)).toMatchObject({ id: 'neodb:u:done', work: { act: 'done', rating: 8 } });
  expect(fromMark({ ...mark, visibility: 1 })).toBeNull();
});

test('Are.na: a saved link keeps its own address on the card', () => {
  const block: Block = { id: 5, type: 'Link', title: 'T', source: { url: 'https://s.example' }, connection: { connected_at: '2026-01-02T03:04:05Z' } };
  expect(fromBlock(block)).toMatchObject({ url: 'https://journal.lok.computer/entry/5', card: { url: 'https://s.example' } });
  expect(fromBlock({ ...block, visibility: 'private' })).toBeNull();
});

test('Atom feeds', () => {
  const entry = (title: string, link: string, rest: string) =>
    `<feed><entry><title>${title}</title><link rel="alternate" href="${link}"></link><published>2026-01-02T03:04:05+00:00</published>${rest}</entry></feed>`;
  expect(parseStatuses(entry('me ❄️ cold &amp; dry', 'https://s/statuses/9', '<content type="html">cold &amp;amp; dry</content>')))
    .toEqual([{ id: 'status:9', source: 'status', at: Date.UTC(2026, 0, 2, 3, 4, 5), url: 'https://s/statuses/9', text: 'cold & dry', face: '❄️' }]);
  expect(parsePosts(entry('Post', 'https://b/article/x/', '<summary>S</summary><content><title>no</title></content>'))[0]).toMatchObject({ id: 'blog:x', title: 'Post', text: 'S' });
});

test('music is counted by day', () => {
  const l = (at: number, track: string, artist: string) => ({ at, track, artist, url: null });
  expect(dayOfMusic('2026-01-02', [l(1, 'a', 'X'), l(3, 'b', 'Y'), l(2, 'b', 'Y')]))
    .toMatchObject({ id: 'music:2026-01-02', at: 3, music: { plays: 3, top: 'Y', tracks: [{ title: 'b', plays: 2 }, { title: 'a', plays: 1 }] } });
});

test('a post shows how it starts, how long it is, and its picture', () => {
  const html = '<p class="reading-time">2204 字 • 阅读时间约 6 分钟</p><p>One <b>two</b></p><p><time>1 Jan</time></p><p><span><img src=a><span>caption</span></span></p><p>![a](b)</p><p>Three</p>';
  expect(opening(html)).toEqual({ text: 'One two\n\nThree', minutes: 6 });
  expect(pictureOf('<meta property="og:image" content="https://i.imgur.com/XZdljkK.png">')).toBe('https://i.imgur.com/XZdljkKl.png');
  expect(pictureOf('<title>x</title>')).toBe('');
});

test('music catches up after a long break, a few pages per visit, and then rests', async () => {
  // 600 plays, one a minute; the first 100 are known
  const all = Array.from({ length: 600 }, (_, i) => (i + 1) * 60);
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    const q = new URL(url).searchParams;
    const max = Number(q.get('max_ts') ?? Infinity);
    const listens = all.filter((t) => t < max).reverse().slice(0, Number(q.get('count')))
      .map((t) => ({ listened_at: t, track_metadata: { track_name: `s${t}`, artist_name: 'a' } }));
    return Response.json({ payload: { listens } });
  });
  const got = new Set<number>();
  let state: unknown = { until: 6000 };
  for (let i = 0; i < 4; i++) {
    const pull = await music.pull({} as Secrets, state);
    pull.listens!.forEach((l) => got.add(l.at));
    state = pull.state;
  }
  expect(state).toEqual({ until: 36000 });
  expect([...got].filter((t) => t > 6_000_000)).toHaveLength(500);
  asked.length = 0;
  await music.pull({} as Secrets, state);
  expect(asked).toHaveLength(1);
  vi.unstubAllGlobals();
});
