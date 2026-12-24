import { get } from '../http.ts';
import { decode, plain } from '../text.ts';
import type { Entry, Source } from '../types.ts';

const tag = (xml: string, name: string) => {
  const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? decode(m[1]!.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')).trim() : '';
};
const href = (xml: string) => decode(/<link\b[^>]*href="([^"]*)"/.exec(xml)?.[1] ?? '');

/** The entries of an Atom feed. Article bodies are cut out first: they are long and not needed. */
const split = (xml: string, body: boolean) =>
  (body ? xml : xml.replace(/<content\b[\s\S]*?<\/content>/g, '')).split(/<entry\b[^>]*>/).slice(1);

export const parseStatuses = (xml: string): Entry[] =>
  split(xml, true).map((e) => {
    const url = href(e);
    const text = plain(tag(e, 'content'));
    // The title is "name face text".
    const face = tag(e, 'title').replace(/^\S+\s+/, '').split(/\s/)[0];
    return {
      id: `status:${url.slice(url.lastIndexOf('/') + 1)}`,
      source: 'status', at: Date.parse(tag(e, 'published')), url, text, face,
    };
  });

export const parsePosts = (xml: string): Entry[] =>
  split(xml, false).map((e) => {
    const url = href(e);
    return {
      id: `blog:${url.replace(/\/$/, '').split('/').pop()}`,
      source: 'blog', at: Date.parse(tag(e, 'published')), url,
      title: tag(e, 'title'), text: plain(tag(e, 'summary')) || undefined,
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
