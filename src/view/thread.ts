// The Thread view: a line with a row for every trace, in blocks of a month.
import { parts, timeOf, toDay, toNum } from '../days.ts';
import type { Row } from '../types.ts';
import type { Block } from './calendar.ts';
import { ARROW, brief, covers, more, SRC, UP } from './render.ts';
import { mark } from './icons.ts';
import { esc, hostOf, OUT, plural } from './text.ts';

const QUIET = 3;
const gapPx = (quiet: number) => Math.min(28 + quiet * 4, 220);

/** One small picture, always in the same column, and how many there are. */
function pic(x: Row): string {
  const all = covers(x);
  return all.length ? `<span class="pic" aria-hidden="true">${all.length > 1 && !x.pile ? all.length : ''}<img src="${esc(all[0]!)}" width="22" height="22" alt="" loading="lazy" decoding="async"></span>` : '';
}

function rowHtml(x: Row): string {
  const name = SRC[x.source].name;
  const go = x.gone ? '' : `<a class="go" href="${esc(x.url!)}" ${OUT} aria-label="Open on ${esc(hostOf(x.url!))}">${ARROW}<span>${name}</span>${mark(x.source)}</a>`;
  return `<article class="rec s-${x.source}${x.gone ? ' gone' : ''}" data-id="${esc(x.id)}"><button class="row" aria-expanded="false"><span class="b"><span>${brief(x)}</span>${more(x)}</span>${pic(x)}<span class="o">${timeOf(x.at)}${UP}</span><span class="s" aria-hidden="true"><span>${name}</span>${mark(x.source)}</span></button>${go}<div class="body"><div inert></div></div></article>`;
}

/** What stands between a day and the newer one above it. */
function between(d: number, newer: number | undefined) {
  const quiet = newer === undefined ? 0 : newer - d - 1;
  return { quiet: quiet >= QUIET ? quiet : 0, year: newer !== undefined && parts(newer).y !== parts(d).y };
}

/** The inside of a block. Without rows, days keep the room their rows will take. */
export function blockHtml(b: Block, newer: number | undefined, perYear: Map<number, number>, rows: Row[] | null): string {
  const byDay = rows && Map.groupBy(rows, (r) => toNum(r.day));
  let h = '';
  b.days.forEach(({ d, lines }, i) => {
    const p = parts(d);
    const { quiet, year } = between(d, i ? b.days[i - 1]!.d : newer);
    if (quiet) h += `<div class="gap" style="height:${gapPx(quiet)}px">${plural(quiet, 'quiet day')}</div>`;
    if (year) h += `<h2 class="year">${p.y}<span>${plural(perYear.get(p.y) ?? 0, 'trace')}</span></h2>`;
    // The month stands beside its days and stays in view with them. On a phone there is no room beside: its first day says it
    if (!i) h += `<div class="mon${b.lines > 2 ? ' tall' : ''}" aria-hidden="true"><b>${p.y} ${p.mon}</b>${b.lines > 2 ? `<small>${plural(b.n, 'trace')}</small><small class="ago"></small>` : ''}</div>`;
    const label = `<span>${p.day} ${p.wd}</span>${i ? '' : `<b>${p.y} ${p.mon} ${p.day} ${p.wd}</b>`}`;
    const inner = byDay ? (byDay.get(d) ?? []).map(rowHtml).join('') : `<div style="height:calc(${lines}*var(--row))"></div>`;
    h += `<section data-d="${d}" class="day${i ? '' : ' first'}"><time datetime="${toDay(d)}">${label}</time><div class="recs">${inner}</div></section>`;
  });
  return h;
}

/** The room a block takes before it is drawn, as CSS. */
export function blockSize(b: Block, newer: number | undefined): string {
  let px = 0;
  let years = 0;
  b.days.forEach(({ d }, i) => {
    const { quiet, year } = between(d, i ? b.days[i - 1]!.d : newer);
    if (quiet) px += gapPx(quiet);
    if (year) years += 1;
  });
  return `calc(${b.lines}*var(--row) + ${b.days.length}*var(--day) + ${years}*var(--year) + ${px}px)`;
}

/** Every block; `rowsOf` gives the rows of those that can be drawn at once. */
export function lineHtml(list: Block[], rowsOf: (b: Block) => Row[] | null | undefined): string {
  const years = yearsOf(list);
  return list.map((b, i) => {
    const newer = i ? list[i - 1]!.days.at(-1)!.d : undefined;
    const rows = rowsOf(b);
    return `<div class="month" data-m="${b.key}" style="--size:${blockSize(b, newer)}"${rows ? ' data-full' : ''}>${rows ? blockHtml(b, newer, years, rows) : ''}</div>`;
  }).join('');
}

export function yearsOf(list: Block[]) {
  const years = new Map<number, number>();
  for (const b of list) years.set(b.y, (years.get(b.y) ?? 0) + b.n);
  return years;
}

/** "lok exists." and what was seen last. */
export function heroHtml(last: Row | undefined, total: number, start: string, today: number): string {
  if (!last) return 'lok exists.';
  const ago = today - toNum(last.day);
  const day = ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : `${ago} days ago`;
  const what = last.music ? `listening to ${esc(last.music.top)}` : `on ${SRC[last.source].name}`;
  return `lok exists. The last trace was ${day}, ${what}. ${plural(total, 'trace')} since ${start.slice(0, 4)}.`;
}
