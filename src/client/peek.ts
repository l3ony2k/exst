/**
 * What opens on the tape, by one rule: it grows out of the place that was pressed, and stays tied to it.
 *
 * The box stands beside its source, with a line to the moment on the axis, and everything else steps back.
 * A number on the axis opens as a list first; one of the list then takes its place, with a way back.
 * On a narrow screen there is no room for a line: the box rises from below, and its source comes to the middle.
 */
import { parts, toNum, two } from '../days.ts';
import type { Row } from '../types.ts';
import { brief, covers, full, goLink, mark, more, SRC, when } from '../view/render.ts';
import { esc, plural } from '../view/text.ts';
import { $, calm, clamp, toHere } from './shell.ts';

export interface Deck {
  /** Where a row is on the tape. */
  x(x: Row): number;
  /** The card of a row, if it has one: sideways on the tape, up and down in its window. */
  card(id: string): { l: number; r: number; t: number; b: number } | undefined;
  /** How far the line is moved now, and moving it, `free` of its usual limits. */
  lift(): number;
  move(to: number, free?: boolean): void;
  /** The row before or after, which may have to be fetched. */
  next(from: Row, s: 1 | -1): boolean;
  fetch(from: Row, s: 1 | -1): Promise<Row | undefined>;
  /** A closer look at these rows, if there is a closer scale. */
  canZoom(): boolean;
  zoom(xs: Row[]): void;
  /** What is drawn may have to look different now. */
  light(ids: ReadonlySet<string>): void;
}

const AWAY = 36; // between a source and its box
const EDGE = 12;
const NONE: ReadonlySet<string> = new Set();
const dayName = (day: string, wd = false) => {
  const p = parts(toNum(day));
  return `${p.mon} ${two(p.day)}${wd ? ` ${p.wd}` : ''}`;
};

export function peek(tape: HTMLElement, deck: HTMLElement, axis: HTMLElement, on: Deck) {
  const box = $('peek');
  const body = $('db');
  const line = document.querySelector<SVGPathElement>('#lead path')!;
  axis.insertAdjacentHTML('beforebegin', '<div id="span" hidden></div><div id="pin" hidden><span></span></div>');
  const span = $('span');
  const pin = $('pin');

  let row: Row | undefined; // what is read
  let group: Row[] | undefined; // the rows of the number it came from, newest first
  let side = 1;
  let left = 0;
  let foot: number | null = null; // while stepping, the buttons stay under the hand
  let was = 0; // the lift before a sheet came up
  let sheet = false;
  let sliding = 0;
  let turn = 0;

  const isOpen = () => !box.hidden;
  const at = () => (row ? on.x(row) : (on.x(group![0]!) + on.x(group!.at(-1)!)) / 2);
  const lineY = () => axis.getBoundingClientRect().top;

  /** What must stay in view beside the box: the moment, with its card if that is near enough. */
  function source() {
    const x = at();
    const ends = row ? [x, x] : [on.x(group!.at(-1)!), on.x(group![0]!)];
    const c = row && on.card(row.id);
    const s = { l: Math.min(ends[0]!, c?.l ?? x) - 10, r: Math.max(ends[1]!, c?.r ?? x) + 10, c };
    return s.r - s.l + box.offsetWidth + AWAY + 2 * EDGE > tape.clientWidth ? { l: x - 10, r: x + 10, c } : s;
  }

  function slide(to: number) {
    to = Math.round(clamp(to, 0, tape.scrollWidth - tape.clientWidth));
    const far = Math.abs(to - tape.scrollLeft);
    if (far < 1) return settle();
    const smooth = !calm.matches && far < tape.clientWidth * 2;
    clearTimeout(sliding);
    sliding = window.setTimeout(settle, smooth ? 900 : 60);
    tape.scrollTo({ left: to, behavior: smooth ? 'smooth' : 'instant' });
  }
  function settle() {
    clearTimeout(sliding);
    sliding = 0;
    if (!isOpen()) return;
    const c = row && on.card(row.id);
    // A card further out than the window comes in
    if (c && !sheet) {
      const top = 34, low = tape.clientHeight - 10;
      if (c.t < top) on.move(on.lift() + top - c.t);
      else if (c.b > low) on.move(on.lift() + low - c.b);
    }
    follow();
    upright();
  }
  tape.addEventListener('scrollend', () => { if (sliding) settle(); });

  /** `stay`: the box keeps its place and the tape moves under it. */
  function seat(stay: boolean) {
    const wide = tape.clientWidth;
    // On its way from here on: a moment that is still out of the window is no reason to close
    clearTimeout(sliding);
    sliding = window.setTimeout(settle, 900);
    const now = innerWidth < 768;
    if (now && !sheet) was = on.lift();
    sheet = now;
    box.classList.toggle('sheet', sheet);
    tape.classList.toggle('sheeted', sheet);
    box.style.maxHeight = '';
    if (sheet) {
      box.style.left = box.style.top = '';
      const room = tape.offsetTop + tape.clientHeight - box.offsetHeight; // the box ends where the tape does
      const c = row && on.card(row.id);
      const y = lineRest();
      const t = Math.min(c?.t ?? y - 10, y - 10);
      const b = Math.max(c?.b ?? y + 10, y + 30);
      const high = 34, low = room - tape.offsetTop - 6;
      const mid = (high + low) / 2 - (t + b) / 2;
      on.move(on.lift() + clamp(y + mid, high + 12, low - 30) - y, true);
      return slide(at() - wide / 2);
    }
    const w = box.offsetWidth;
    const s = source();
    const x = tape.scrollLeft;
    const both = s.r - s.l + AWAY + EDGE; // the source wholly in the window, and the way to the box
    const beside = (from: number) => (side > 0 ? clamp(s.r - from + AWAY, both, wide - EDGE - w) : clamp(s.l - from - AWAY - w, EDGE, wide - both - w));
    if (!stay) {
      const right = wide - EDGE - (s.r - x);
      const before = s.l - x - EDGE;
      side = right >= w + AWAY ? 1 : before >= w + AWAY ? -1 : right >= before ? 1 : -1;
      left = beside(x);
      foot = null;
    }
    let to = clamp(side > 0 ? s.r - (left - AWAY) : s.l - (left + w + AWAY), 0, tape.scrollWidth - wide);
    // At an end of the tape there may be no room to move: then the box goes to the other side
    if (side > 0 ? s.r - to > left - 20 : s.l - to < left + w + 20) { side = -side; left = beside(to); to = clamp(to, 0, tape.scrollWidth - wide); }
    box.style.left = `${Math.round(left)}px`;
    upright();
    slide(to);
  }
  /** Where the line will be, moves that are still under way counted as done. */
  const lineRest = () => parseFloat(axis.style.top) + on.lift();

  /** Up and down: in the half of its source if it fits there, so that the axis stays free; else across it. */
  function upright() {
    if (sheet || !isOpen()) return;
    const high = tape.offsetTop + 34;
    const low = tape.offsetTop + tape.clientHeight - 10;
    if (foot !== null) box.style.maxHeight = `${foot - high}px`;
    else box.style.maxHeight = `${low - high}px`;
    const h = box.offsetHeight;
    const y = tape.offsetTop + lineRest();
    const c = row && on.card(row.id);
    const mid = c && tape.offsetTop + (c.t + c.b) / 2;
    const below = mid !== undefined && mid > y;
    let top: number;
    if (foot !== null) top = foot - h;
    else if (below ? h <= low - y - 34 : h <= y - 20 - high) {
      top = below ? clamp(mid - h / 2, y + 34, low - h) : clamp(mid === undefined ? y - 36 - h : mid - h / 2, high, y - 20 - h);
    } else top = clamp(y - h / 2, high, low - h);
    box.style.top = `${Math.round(top)}px`;
    track();
  }

  /** The line from the moment to the box, drawn again on every move. */
  function track() {
    if (!isOpen()) return;
    const x = at() - tape.scrollLeft;
    if (!sliding && (x < -2 || x > tape.clientWidth + 2)) return close();
    if (sheet) return line.setAttribute('d', '');
    const r = box.getBoundingClientRect();
    const y = lineY() + 0.5;
    const to = r.bottom < y ? r.bottom - 1 : r.top > y ? r.top + 1 : y;
    line.setAttribute('d', `M${x} ${y}L${x < r.left + r.width / 2 ? r.left : r.right} ${to}`);
  }
  /** The line on the tape glides when it is moved, and nothing tells of its steps: look for as long as that takes. */
  function follow(until = performance.now() + 340) {
    cancelAnimationFrame(turn);
    turn = requestAnimationFrame(() => { track(); if (performance.now() < until && isOpen()) follow(until); });
  }

  function draw() {
    const list = !row;
    const xs = group;
    $('back').hidden = !(row && xs);
    if (xs) $('back').lastElementChild!.textContent = plural(xs.length, 'trace');
    $('step').hidden = list;
    $('closer').hidden = !list || !on.canZoom();
    box.classList.toggle('list', list);
    if (row) {
      $('dt').innerHTML = `${mark(row.source)}<span>${SRC[row.source].name}, </span>${when(row)}`;
      body.dataset.row = row.id;
      body.innerHTML = full(row);
      $('way').innerHTML = goLink(row, 'x-bar');
      $<HTMLButtonElement>('older').disabled = !can(1);
      $<HTMLButtonElement>('newer').disabled = !can(-1);
    } else {
      const [a, b] = [xs!.at(-1)!.day, xs![0]!.day];
      $('dt').textContent = `${plural(xs!.length, 'trace')}, ${dayName(a)}${a === b ? '' : ` to ${dayName(b)}`}`;
      delete body.dataset.row;
      body.innerHTML = xs!.map((x, i) => {
        const pic = covers(x)[0];
        return `<button type="button" class="one" data-n="${i}"><small>${a === b ? when(x).slice(11) : dayName(x.day)}</small>${mark(x.source)}<span>${brief(x)}</span>${more(x)}${pic ? `<img src="${esc(pic)}" alt="" loading="lazy">` : ''}</button>`;
      }).join('');
      $('way').innerHTML = '';
    }
    // On the axis: the moment, or the days a number stands for
    pin.hidden = list;
    span.hidden = !xs;
    pin.style.top = span.style.top = axis.style.top;
    if (row) {
      pin.style.left = `${on.x(row)}px`;
      pin.firstElementChild!.textContent = dayName(row.day, true);
    }
    if (xs) {
      const [l, r] = [on.x(xs.at(-1)!), on.x(xs[0]!)];
      span.style.left = `${l - 4}px`;
      span.style.width = `${r - l + 8}px`;
    }
    tape.classList.add('peeking');
    on.light(new Set(row ? [row.id] : []));
  }
  function show(stay: boolean) {
    // Stepping, what was at the foot of the box stays there
    if (stay && !sheet && foot === null) foot = box.getBoundingClientRect().bottom;
    draw();
    const first = box.hidden;
    box.hidden = false;
    seat(stay && !first);
    if (row) toHere(body); else body.scrollTop = 0;
    follow();
  }

  function open(x: Row) {
    if (isOpen() && !group && row === x) return close();
    row = x;
    group = undefined;
    show(false);
    box.focus({ preventScroll: true });
  }
  function openAll(xs: Row[]) {
    if (isOpen() && group?.[0] === xs[0]) return close();
    row = undefined;
    group = xs;
    show(false);
    box.focus({ preventScroll: true });
  }
  function close() {
    if (!isOpen()) return;
    const held = box.contains(document.activeElement);
    const id = (group?.[0] ?? row)?.id;
    box.hidden = pin.hidden = span.hidden = true;
    body.textContent = ''; // a video in it stops
    clearTimeout(sliding);
    sliding = 0;
    row = group = undefined;
    foot = null;
    line.setAttribute('d', '');
    tape.classList.remove('peeking', 'sheeted');
    if (sheet) on.move(was, true);
    sheet = false;
    on.light(NONE);
    if (held && id) deck.querySelector<HTMLElement>(`button[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }

  const inGroup = (s: 1 | -1) => group && group[group.indexOf(row!) + s];
  const can = (s: 1 | -1) => (group ? !!inGroup(s) : on.next(row!, s));
  async function step(s: 1 | -1) {
    const from = row;
    if (!from) return;
    const to = group ? inGroup(s) : await on.fetch(from, s);
    if (!to || row !== from) return; // closed or gone on, in the meantime
    row = to;
    show(true);
  }
  $('older').onclick = () => step(1);
  $('newer').onclick = () => step(-1);
  $('back').onclick = () => { row = undefined; show(true); box.focus({ preventScroll: true }); };
  $('shut').onclick = close;
  $('closer').onclick = () => { const xs = group!; close(); on.zoom(xs); };
  body.addEventListener('click', (e) => {
    const n = (e.target as Element).closest<HTMLElement>('.one')?.dataset.n;
    if (!n || !group) return;
    row = group[Number(n)];
    show(true);
    box.focus({ preventScroll: true });
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen() || document.querySelector('dialog[open],.lok-menu:popover-open')) return;
    close();
  });
  // Opening a fold or the rest of the songs changes its height
  new ResizeObserver(upright).observe(box);

  return { open, openAll, close, track, isOpen };
}
