import { get } from '../http.ts';
import { decode, plain } from '../text.ts';
import type { Entry, Source } from '../types.ts';

const tag = (xml: string, name: string) => {
  const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? decode(m[1]!.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')).trim() : '';
};
const href = (xml: string) => decode(/<link\b[^>]*href="([^"]*)"/.exec(xml)?.[1] ?? '');

const split = (xml: string) => xml.split(/<entry\b[^>]*>/).slice(1);

export const parseStatuses = (xml: string): Entry[] =>
  split(xml).map((e) => {
    const url = href(e);
    const text = plain(tag(e, 'content'));
    // The title is "name face text".
    const face = tag(e, 'title').replace(/^\S+\s+/, '').split(/\s/)[0];
    return {
      id: `status:${url.slice(url.lastIndexOf('/') + 1)}`,
      source: 'status', at: Date.parse(tag(e, 'published')), url, text, face,
    };
  });

/** The first paragraphs of a post, enough to see what it is about, and how long it takes to read. */
export function opening(html: string): Pick<Entry, 'text' | 'minutes'> {
  const said: string[] = [];
  let size = 0;
  for (const [, inner] of html.replace(/<p class="reading-time">.*?<\/p>/, '').matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    const p = plain(inner!);
    // Words under pictures, and the date on the page, are not the start of the text
    if (!p || /!\[|\[photos\]|<img|<time/.test(inner!)) continue;
    said.push(p);
    if ((size += p.length) > 260) break;
  }
  const minutes = Number(/阅读时间约 (\d+) 分钟/.exec(html)?.[1]);
  return { text: said.join('\n\n').slice(0, 600) || undefined, minutes: minutes || undefined };
}
/** The picture a page gives itself for links to it. */
export const pictureOf = (page: string) =>
  decode(/<meta property="og:image" content="([^"]*)"/.exec(page)?.[1] ?? '')
    .replace(/(i\.imgur\.com\/\w{7})\.(png|jpg)$/, '$1l.$2'); // Imgur keeps a smaller one

export const parsePosts = (xml: string): Entry[] =>
  split(xml).map((e) => {
    const url = href(e);
    // Bodies are long, and their start is all that is needed
    const body = e.indexOf('<content');
    const head = body < 0 ? e : e.slice(0, body);
    const start = opening(body < 0 ? '' : decode(e.slice(body, body + 9000)));
    return {
      id: `blog:${url.replace(/\/$/, '').split('/').pop()}`,
      source: 'blog', at: Date.parse(tag(head, 'published')), url,
      title: tag(head, 'title'), ...start, text: start.text ?? (plain(tag(head, 'summary')) || undefined),
    };
  });

const oldest = (entries: Entry[]) => (entries.length ? Math.min(...entries.map((e) => e.at)) : undefined);

export const status: Source = {
  id: 'status',
  every: 30,
  async pull() {
    const entries = parseStatuses(await (await get('https://status.cafe/users/lok.atom')).text());
    return { entries, completeSince: oldest(entries) };
  },
};

export const blog: Source = {
  id: 'blog',
  every: 60,
  async pull() {
    const entries = parsePosts(await (await get('https://l3on.site/feed/')).text());
    return { entries, completeSince: oldest(entries) };
  },
};
