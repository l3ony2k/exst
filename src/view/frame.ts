// The page around every view. Top: where you are, how to look at it, what this is.
// Bottom, near the thumb: which sources, back to today, light or dark.
import type { Overview } from '../types.ts';
import { blocks, counts, unpack } from './calendar.ts';
import { CROSS, icon, KEYS, SRC } from './render.ts';
import { mark, SPRITE } from './icons.ts';
import { OUT, plural } from './text.ts';

export const VIEWS = {
  thread: { name: 'Thread', path: '/', icon: 'M4 2v12M7.5 4H13M7.5 8H13M7.5 12H11' },
  grid: { name: 'Grid', path: '/grid', icon: 'M3 3h1v1H3zM8 3h1v1H8zM12 8h1v1h-1zM3 8h1v1H3zM8 12h1v1H8zM12 3h1v1h-1z' },
  tape: { name: 'Tape', path: '/tape', icon: 'M2 8h12M4.5 5.5v5M8 3v10M11.5 6v4' },
} as const;
export type View = keyof typeof VIEWS;

export const MARK = '<span class="x-mark" role="img" aria-label="ex.st"><span>ex</span><i></i><span>st</span></span>';

export function frame(here: View, o: Overview): { top: string; bottom: string } {
  const all = unpack(o);
  const total = blocks(all, new Set()).reduce((n, b) => n + b.n, 0);
  const each = (s: (typeof KEYS)[number]) => [...all.get(s)!.values()].reduce((n, v) => n + counts(s, v), 0);
  const views = Object.entries(VIEWS).map(([k, v]) =>
    `<a class="lok-btn x-view" href="${v.path}" aria-label="${v.name}"${k === here ? ' aria-current="page"' : ''}>${icon(v.icon)}<span>${v.name}</span></a>`);
  const item = (k: string, name: string, n: number) =>
    `<button class="lok-menu-item" type="button" role="menuitemcheckbox" aria-checked="${!k}" data-k="${k}"><span>${k ? mark(k as (typeof KEYS)[number]) : ''}${name}</span><small>${n.toLocaleString('en')}</small></button>`;
  const places = KEYS.map((k) =>
    `<dt>${mark(k)}${SRC[k].name}</dt><dd><a href="${SRC[k].url}" ${OUT}>${SRC[k].place}</a>${o.checked[k] ? `<small data-checked="${o.checked[k]}"></small>` : ''}</dd>`);
  return {
    top: `${SPRITE}<header class="lok-bar lok-bar-fixed x-head"><div class="x-lead"><a class="x-brand" href="#" aria-label="ex.st, back to today">${MARK}</a><div class="x-where"><b></b><span></span><span></span></div></div><span class="lok-spacer"></span>
<nav class="lok-join" aria-label="View">${views.join('')}</nav>
<button class="lok-btn" type="button" data-dialog="about">About</button></header>`,
    bottom: `<footer class="lok-bar lok-bar-fixed lok-bar-foot"><button class="lok-btn" id="src" type="button" popovertarget="srcs" aria-haspopup="menu"><span>All sources</span>${icon('M4.5 10L8 6.5l3.5 3.5')}</button><span class="lok-spacer"></span>
${here === 'thread' ? '<button class="lok-btn" id="closeall" type="button" data-confirm="" hidden>Close all</button>' : ''}<button class="lok-btn" id="today" type="button" aria-label="Today" disabled>${icon(here === 'tape' ? 'M3 8h9M8.5 4.5L12 8l-3.5 3.5' : 'M8 13V4M4.5 7.5L8 4l3.5 3.5')}<span>Today</span></button><button class="lok-btn lok-btn-icon" id="theme" type="button" aria-label="Light or dark">${icon('M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M8 2.5v11M10 4v8M12 5v6')}</button></footer>
<div class="lok-menu x-srcs" id="srcs" popover role="menu" aria-label="Sources">${item('', 'All sources', total)}<hr>${KEYS.map((k) => item(k, SRC[k].name, each(k))).join('')}</div>
<dialog class="lok-dialog" id="about" aria-labelledby="about-t"><h2 class="lok-window-title"><span class="lok-cut" id="about-t">About</span><button class="lok-btn lok-btn-icon" data-close aria-label="Close">${CROSS}</button></h2>
<div class="lok-dialog-body x-about"><p class="x-big">${MARK}</p>
<p>This is <i>exist</i> with the i missing. Only its dot is left.</p>
<p>I'm lok. I write, listen, watch and collect things in different corners of the web. This page gathers what I leave there, one day at a time, and that is how the i gets filled in.</p>
<dl>${places.join('')}</dl>
<p class="lok-muted x-small">${plural(total, 'trace')} since ${o.start}. Days begin at midnight in UTC+8.</p></div></dialog>`,
  };
}
