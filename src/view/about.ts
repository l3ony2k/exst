// What About says, apart from the numbers. Change the words and the badges here.
import { esc, OUT } from './text.ts';

/** One paragraph each, as HTML. The first is set larger. */
const WORDS = [
  'This is <i>exist</i> with the i missing. Only its dot is left.',
  "I'm lok. I write, listen, watch and collect things in different corners of the web. This page gathers what I leave there, one day at a time, and that is how the i gets filled in.",
];

/** 88 by 31 each: where it goes, its picture, which has a `-light` one beside it, and what it says. */
const BADGES = [
  ['/', '/88x31', 'ex.st'],
  ['mailto:i@ex.st', '/email-88x31', 'Write to i@ex.st'],
  ['https://lok.computer', '/lok-computer-88x31', 'lok.computer'],
  ['https://l3on.site', '/l3on-site-88x31', 'l3on.site'],
] as const;

export const WORDS_HTML = `<div class="x-say">${WORDS.map((p) => `<p>${p}</p>`).join('\n')}</div>`;
/** Both are named, and only the one that is shown is fetched. */
export const BADGES_HTML = `<div class="x-badges">${BADGES.map(([to, src, name]) =>
  `<a href="${esc(to)}"${to.startsWith('http') ? ` ${OUT}` : ''} aria-label="${esc(name)}">${['', '-light'].map((end) => `<img class="on${end || '-dark'}" src="${src}${end}.gif" width="88" height="31" alt="" loading="lazy">`).join('')}</a>`).join('')}</div>`;
