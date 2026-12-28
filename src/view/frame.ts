// The page around every view. Top: where you are, how to look at it, what this is.
// Bottom, near the thumb: which sources, back to today, light or dark.
import type { Overview, SourceId } from '../types.ts';
import { info } from './info.ts';
import { counts } from './calendar.ts';
import { icon, KEYS, SRC, mark } from './render.ts';
import { SPRITE } from './icons.ts';

export const VIEWS = {
  thread: { name: 'Thread', path: '/thread', icon: 'M4 2v12M7.5 4H13M7.5 8H13M7.5 12H11' },
  grid: { name: 'Grid', path: '/grid', icon: 'M3 3h1v1H3zM8 3h1v1H8zM12 8h1v1h-1zM3 8h1v1H3zM8 12h1v1H8zM12 3h1v1h-1z' },
  tape: { name: 'Tape', path: '/tape', icon: 'M2 8h12M4.5 5.5v5M8 3v10M11.5 6v4' },
} as const;
export type View = keyof typeof VIEWS;

export const MARK = '<span class="x-mark" role="img" aria-label="ex.st"><span>ex</span><i></i><span>st</span></span>';

/** Over the columns of the grid. How much of a name there is room for is up to the stylesheet. */
export const headsHtml = () => KEYS.map((k) => {
  const { name, short } = SRC[k];
  const wide = k === 'fediverse' || k === 'bluesky' ? short : name;
  return `<span>${mark(k)}${wide === short ? `<i>${short}</i>` : `<i class="wide">${wide}</i><i class="slim">${short}</i>`}</span>`;
}).join('');

/** `all` is the overview unpacked, `total` the number of traces: the page has both already. */
export function frame(here: View, o: Overview, all: Map<SourceId, Map<number, number>>, total: number): { top: string; bottom: string } {
  const sums = new Map(KEYS.map((k) => [k, [...all.get(k)!.values()].reduce((n, v) => n + counts(k, v), 0)]));
  const each = (s: SourceId) => sums.get(s)!;
  const views = Object.entries(VIEWS).map(([k, v]) =>
    `<a class="lok-btn x-view" href="${v.path}" aria-label="${v.name}"${k === here ? ' aria-current="page"' : ''}>${icon(v.icon)}<span>${v.name}</span></a>`);
  const item = (k: string, name: string, n: number) =>
    `<button class="lok-menu-item" type="button" role="menuitemcheckbox" aria-checked="${!k}" data-k="${k}"><span>${k ? mark(k as SourceId) : ''}${name}</span><small>${n.toLocaleString('en')}</small></button>`;
  /** One of a few, the first unless chosen otherwise: see theme() in shell.ts */
  const pick = (what: 'theme' | 'color', names: string[]) => `<div role="group" aria-label="${what === 'theme' ? 'Light or dark' : 'Colours'}">${names.map((name, i) =>
    `<button class="lok-menu-item" type="button" role="menuitemradio" aria-checked="${!i}" data-set="${what}" data-to="${name.toLowerCase()}"><span>${name}</span>${what === 'color' ? `<i data-color="${name.toLowerCase()}"></i>` : ''}</button>`).join('')}</div>`;
  return {
    top: `${SPRITE}<header class="lok-bar lok-bar-fixed x-head"><div class="x-lead"><button class="lok-btn x-brand" type="button" data-dialog="info" aria-label="Info">${here === 'thread' ? '<span class="x-ask" aria-hidden="true">Info</span>' : ''}${MARK}</button><div class="x-where"><b></b><span></span><span></span></div></div><span class="lok-spacer"></span>
<nav class="lok-join" aria-label="View">${views.join('')}</nav></header>`,
    bottom: `<footer class="lok-bar lok-bar-fixed lok-bar-foot"><button class="lok-btn" id="src" type="button" popovertarget="srcs" aria-haspopup="menu"><span>All sources</span>${icon('M4.5 10L8 6.5l3.5 3.5')}</button><span class="lok-spacer"></span>
${here === 'thread' ? '<button class="lok-btn" id="closeall" type="button" data-confirm="" hidden>Close all</button>' : ''}<button class="lok-btn" id="today" type="button" aria-label="Today" disabled>${icon(here === 'tape' ? 'M3 8h9M8.5 4.5L12 8l-3.5 3.5' : 'M8 13V4M4.5 7.5L8 4l3.5 3.5')}<span>Today</span></button><button class="lok-btn lok-btn-icon" id="theme" type="button" popovertarget="themes" aria-haspopup="menu" aria-label="Theme">${icon('M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M8 2.5v11M10 4v8M12 5v6')}</button></footer>
<div class="lok-menu x-srcs" id="srcs" popover role="menu" aria-label="Sources">${item('', 'All sources', total)}<hr>${KEYS.map((k) => item(k, SRC[k].name, each(k))).join('')}</div>
<div class="lok-menu x-srcs x-themes" id="themes" popover role="menu" aria-label="Theme">${pick('theme', ['System', 'Light', 'Dark'])}<hr>${pick('color', ['Default', 'Soft', 'Cold', 'Warm'])}</div>
${info(here, MARK, o, all, total, each)}`,
  };
}
