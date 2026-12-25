import type { Counts } from './types.ts';
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const decode = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] !== '#') return NAMED[name.toLowerCase()] ?? whole;
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

/** Whether HTML holds more than paragraphs, line breaks and links. */
export const isRich = (html: string) => /<(strong|b|em|i|u|del|s|code|pre|blockquote|ul|ol|h[1-6]|hr|sub|sup)\b/i.test(html);

/** HTML to plain text. Links become their full address; mentions and tags keep their text. */
export function plain(html: string): string {
  const text = html
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs: string, inner: string) => {
      const label = inner.replace(/<[^>]+>/g, '');
      const href = /href="([^"]*)"/i.exec(attrs)?.[1];
      return !href || /^[@#]/.test(label) ? label : href;
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|blockquote|h\d)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  return decode(text).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Numbers worth keeping: those above zero, or nothing at all. */
export function tally(replies = 0, boosts = 0, likes = 0): Counts | undefined {
  if (!replies && !boosts && !likes) return undefined;
  return { ...(replies && { replies }), ...(boosts && { boosts }), ...(likes && { likes }) };
}
