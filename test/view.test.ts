import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { page, THEME } from '../src/page.ts';
import { foldSql, save, toRows } from '../src/store.ts';
import type { Row } from '../src/types.ts';
import { brief, covers, full, more, opened } from '../src/view/render.ts';
import { blocks } from '../src/view/calendar.ts';
import { mdHtml, plainHtml, richHtml } from '../src/view/text.ts';
import { testDb } from './d1.ts';

const at = Date.UTC(2026, 0, 10);
const row = (over: Partial<Row>): Row => ({ id: 'fediverse:1', source: 'fediverse', at, day: '2026-01-10', url: 'https://rex.cat/1', ...over });
afterEach(() => opened.clear());

test('a folded row shows nothing of what it holds until it is opened', () => {
  const secret = { text: 'SECRET', media: [{ type: 'image' as const, url: 'https://x/SECRET', thumb: 'https://x/SECRET' }] };
  const x = row({ ...secret, fold: 'heavy', parts: [row({ ...secret, fold: 'heavy' }), row({ id: 'fediverse:2', text: 'SECRET' })] });
  expect(brief(x) + full(x) + covers(x)).not.toContain('SECRET');
  expect(brief(x)).toContain('Folded: heavy');
  opened.add(x.id);
  expect(full(x)).toContain('SECRET');
});

test('a mark shows its score in the line, unless it is folded', () => {
  const x = row({ title: 'Film', work: { act: 'done', kind: 'movie', rating: 8 } });
  expect(more(x)).toContain('>8/10<');
  expect(more({ ...x, fold: 'heavy' })).toBe('');
  expect(more({ ...x, work: { ...x.work!, rating: undefined } })).toBe('');
});

test('a fold further down a thread still asks after the thread is open', () => {
  const x = row({ text: 'one', parts: [row({ text: 'one' }), row({ id: 'fediverse:2', text: 'SECRET', fold: 'film' })] });
  expect(full(x)).not.toContain('SECRET');
  opened.add('fediverse:2');
  expect(full(x)).toContain('SECRET');
});

test('spoilers are left out of the line, and covered in the text', () => {
  expect(brief(row({ text: 'good >!he dies!< end' }))).toBe('good [spoiler] end');
  expect(plainHtml('a >!b!< c')).toMatch(/^<p>a <span class="x-spoil"[^>]*><span>b<\/span><\/span> c<\/p>$/);
});

test('text from elsewhere cannot add markup', () => {
  const bad = '<img src=x onerror=alert(1)> [x](javascript:alert(1)) "q" https://a.example/"onmouseover=1';
  for (const html of [plainHtml(bad), mdHtml(bad), brief(row({ text: bad })), full(row({ text: bad, title: bad, url: 'https://x/"><script>' }))]) {
    expect(html).not.toMatch(/<img src=x|href="javascript|<script|"onmouseover/);
  }
});

test('addresses become links without the marks that close the sentence', () => {
  expect(plainHtml('看 https://a.example/b?x=1&y=2。好')).toContain('<a href="https://a.example/b?x=1&amp;y=2"');
  expect(plainHtml('(https://a.example/b).')).toContain('href="https://a.example/b"');
  expect(plainHtml('https://a.example/w_(x)')).toContain('href="https://a.example/w_(x)"');
});

test('the Markdown of the journal', () => {
  expect(mdHtml('#### Q\n- a **b**\n- c\n\n> q\n\n---\none\ntwo _e_ `x*y*`')).toBe(
    '<h4>Q</h4><ul><li>a <strong>b</strong></li><li>c</li></ul><blockquote><p>q</p></blockquote><hr><p>one<br>two <em>e</em> <code class="lok-code">x*y*</code></p>');
  expect(mdHtml('[a](https://x.example) *** 警告 ***')).toContain('*** 警告 ***');
});

test('a page comes with its newest months drawn, and nothing folded in its HTML', async () => {
  const db = testDb();
  await save(db, 'status', { entries: [1, 2].map((n) => ({ id: `status:${n}`, source: 'status' as const, at: at + n * 1000, url: 'https://x/', text: `<t${n}>`, face: 'x' })) }, 1);
  const quote = (v: string | null) => (v === null ? 'NULL' : `'${v}'`);
  for (const sql of foldSql(['status:2'], { folded: true, note: 'heavy' }, 2, quote).split(';\n')) await db.prepare(sql).run();
  const html = await page(db, 'thread', '<!--head--><!--top--><!--hero--><!--line--><!--bottom--><!--data-->', at + 86_400_000);
  const [seen] = html.split('id="data"');
  expect(seen).toContain('&lt;t1&gt;');
  expect(seen).not.toContain('t2');
  expect(seen).toContain('Folded: heavy');
  expect(seen).toContain('last seen yesterday on Status.<br>2 traces since 2026.');
  expect(html).not.toMatch(/<t1>|<!--/);
});

test('the policy allows the one script inside the page', () => {
  const hash = createHash('sha256').update(THEME).digest('base64');
  expect(readFileSync(join(import.meta.dirname, '../src/worker.ts'), 'utf8')).toContain(`'sha256-${hash}'`);
});

test('formatted posts keep their formatting, and only that', () => {
  expect(richHtml('<p>a <b>b</b> :cat:</p><ul><li><code>x &lt; :cat:</code></li></ul>', { cat: 'https://e/c.png' })).toMatch(
    /^<p>a <strong>b<\/strong> <img class="x-emoji" src="https:\/\/e\/c.png"[^>]*><\/p><ul><li><code class="lok-code">x &lt; :cat:<\/code><\/li><\/ul>$/);
  expect(richHtml('<a class="u" href="https://a.example/?x=1&amp;y=2" onclick="x()">t</a>')).toBe('<a href="https://a.example/?x=1&amp;y=2" target="_blank" rel="noopener">t</a>');
  expect(richHtml('<a href="javascript:x()">t</a><script>x()</script><img src=x onerror=x()><p style="x">y')).toBe('t<p>y</p>');
  expect(richHtml('<ul><li><b>a</li></ul></div>')).toBe('<ul><li><strong>a</strong></li></ul>');
  expect(richHtml('1 &lt;script&gt; 2 < 3')).toBe('1 &lt;script&gt; 2 &lt; 3');
});

test('a day of bulk imports is one line that holds the others', async () => {
  const marks = Array.from({ length: 12 }, (_, i) => row({ id: `neodb:${i}`, source: 'neodb', at: at + i, title: `F${i}`, work: { act: 'done', kind: 'movie' } }));
  marks[3]!.fold = 'heavy';
  const rows = toRows([...marks, row({})], '2026-01');
  expect(rows.map((r) => r.id)).toEqual(['pile:neodb:2026-01-10', 'fediverse:1']);
  expect(brief(rows[0]!)).toBe('<b>12 marks</b>');
  expect(full(rows[0]!)).toContain('F11');
  expect(full(rows[0]!)).not.toContain('F3<');
  expect(toRows(marks.slice(0, 10), '2026-01')).toHaveLength(10);
  const [b] = blocks(new Map([['neodb', new Map([[1, 12]])]]), new Set());
  expect([b!.n, b!.lines]).toEqual([12, 1]);
});

test('what others did is told under the post, not in the line, and not while it is folded', () => {
  const x = row({ text: 'a', counts: { replies: 1, boosts: 5 } });
  expect(full(x)).toContain('<span>1 reply</span><span>5 boosts</span>');
  expect(full(x)).not.toContain('like');
  expect(brief(x) + more(x)).not.toContain('boost');
  expect(full(row({ source: 'bluesky', text: 'a', counts: { boosts: 1, likes: 2 } }))).toContain('<span>1 repost</span><span>2 likes</span>');
  expect(full({ ...x, fold: 'heavy' })).not.toContain('boosts');
});

test('the small pictures of a row: all of a thread, none that are folded', () => {
  const img = (n: string) => ({ type: 'image' as const, url: `https://x/${n}`, thumb: `https://x/${n}s` });
  const one = row({ media: [img('a'), img('b')] });
  expect(covers(one)).toEqual(['https://x/as', 'https://x/bs']);
  const parts = [one, row({ id: 'fediverse:2', media: [img('c')] }), row({ id: 'fediverse:3', media: [img('SECRET')], fold: 'film' })];
  expect(covers({ ...one, parts })).toEqual(['https://x/as', 'https://x/bs', 'https://x/cs']);
  expect(covers({ ...one, fold: 'heavy' })).toEqual([]);
});

test('songs are grouped by artist, who is named once, most played first', () => {
  const t = (title: string, artist: string, plays: number) => ({ title, artist, plays });
  const html = full(row({ source: 'music', music: { plays: 6, top: 'B', tracks: [t('a1', 'A', 2), t('b1', 'B', 1), t('b2', 'B', 2)] } }));
  expect([...html.matchAll(/>([ab]\d)/g)].map((m) => m[1])).toEqual(['b1', 'b2', 'a1']);
  expect(html.match(/class="who"/g)).toHaveLength(2);
});

test('every song has its cover, or an empty box', () => {
  const t = (title: string, cover?: string) => ({ title, artist: 'A', plays: 1, cover });
  const html = full(row({ source: 'music', music: { plays: 4, top: 'A', tracks: [t('a', 'x'), t('b', 'x'), t('c', 'y'), t('d')] } }));
  expect(html.match(/<img/g)).toHaveLength(3);
  expect(html.match(/class="cov"/g)).toHaveLength(4);
});

test('a long day of songs opens in full on request', () => {
  const tracks = Array.from({ length: 50 }, (_, i) => ({ title: `t${i}`, artist: `A${i}`, plays: 1 }));
  const html = full(row({ source: 'music', music: { plays: 50, top: 'A0', tracks } }));
  expect(html.match(/<li hidden/g)).toHaveLength(20);
  expect(html).toContain('Show 20 more');
});

test('the bare address leads to the view looked at last', async () => {
  const { default: worker } = await import('../src/worker.ts');
  const to = async (cookie?: string) => {
    const r = await worker.fetch(new Request('https://ex.st/?a=1', { headers: { 'Sec-Fetch-Mode': 'navigate', ...(cookie && { Cookie: cookie }) } }) as never, {} as never, {} as never);
    return `${r.status} ${r.headers.get('Location')}`;
  };
  expect(await to()).toBe('302 /thread?a=1');
  expect(await to('x=1; view=tape')).toBe('302 /tape?a=1');
  expect(await to('view=toString')).toBe('302 /thread?a=1');
  expect(await to('preview=grid')).toBe('302 /thread?a=1');
});

test('the bare address is named after the site in a preview', async () => {
  const html = '<title>ex.st (thread)</title><!--head-->';
  const bare = await page(testDb(), 'thread', html, Date.now(), true);
  expect(bare).toContain('<title>ex.st</title>');
  expect(bare).toContain('<meta property="og:title" content="ex.st"><meta property="og:url" content="https://ex.st/">');
  expect(await page(testDb(), 'thread', html)).toContain('content="ex.st (thread)"><meta property="og:url" content="https://ex.st/thread">');
});
