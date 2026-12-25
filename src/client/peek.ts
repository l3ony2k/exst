/**
 * What opens on the tape, by one rule: it grows out of the place that was pressed, and stays tied to it.
 *
 * A card becomes the box, and the box becomes the card again: the two are never seen together. From a mark on
 * the axis it grows beside the mark. A line ties it to its moment, which it never covers; the rest steps back.
 * A number on the axis opens as a list first; one of the list then takes its place, with a way back.
 * On a narrow screen there is no room for a line: the box goes to the lower half, and its moment comes to the middle of the upper one.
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
  let here = false; // open, or on its way there; not on its way back
  let left = 0;
  let slot = 0; // where in the window its moment is, or will be
  let below = false; // which side of the axis
  let foot: number | null = null; // while stepping, the buttons stay under the hand
  let was = 0; // the lift before the lower half was taken
  let sheet = false;
  let own = false; // the line is being moved from here
  let sliding = 0;
  let turn = 0;
  let growing: { a: Animation[]; end: () => void } | undefined;

  const isOpen = () => here;
  const cardOf = () => (row && on.card(row.id)) || undefined;
  /** The middle and half the width of what it stands for on the axis. */
  const place = () => {
    if (row) return { x: on.x(row), half: 6 };
    const [a, b] = [on.x(group!.at(-1)!), on.x(group![0]!)];
    return { x: (a + b) / 2, half: (b - a) / 2 + 10 };
  };
  const lineY = () => axis.getBoundingClientRect().top;
  /** Where the line will be, moves that are still under way counted as done. */
  const lineRest = () => tape.offsetTop + parseFloat(axis.style.top) + on.lift();
  function move(to: number) {
    own = true;
    on.move(to, true);
    own = false;
  }

  function slide(to: number) {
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
    follow();
  }
  tape.addEventListener('scrollend', () => { if (sliding) settle(); });

  /** Up and down: on the side of its card if it fits there, so that the axis stays free; else across it. */
  let tall = 0;
  function upright(): boolean {
    const high = tape.offsetTop + 34;
    const low = tape.offsetTop + tape.clientHeight - 10;
    const y = lineRest();
    box.style.maxHeight = `${low - high}px`;
    const h = (tall = box.offsetHeight);
    const c = cardOf();
    const over = h <= y - 20 - high;
    const under = h <= low - y - 34;
    if (foot === null) below = c ? tape.offsetTop + (c.t + c.b) / 2 > y : !over && under;
    const want = foot !== null ? foot - h : c ? tape.offsetTop + (c.t + c.b - h) / 2 : below ? y + 46 : y - 36 - h;
    let top: number;
    if (below ? under : over) top = below ? clamp(want, y + 34, low - h) : clamp(want, high, y - 20 - h);
    else top = clamp(foot !== null ? want : y - h / 2, high, low - h);
    box.style.top = `${Math.round(top)}px`;
    return top < y + 30 && top + h > y - 16;
  }
  /** A box across the axis stands beside its moment, on the side of its card if there is room. */
  function aside(x: number, half: number, to = 1): number {
    const wide = tape.clientWidth;
    const w = box.offsetWidth;
    const fits = (s: number) => (s > 0 ? wide - x : x) - half - AWAY - EDGE >= w;
    const s = fits(to) ? to : fits(-to) ? -to : x < wide / 2 ? 1 : -1;
    return clamp(s > 0 ? x + half + AWAY : x - half - AWAY - w, EDGE, wide - EDGE - w);
  }

  /** `stay`: the box keeps its place and the tape moves under it. */
  function seat(stay: boolean) {
    const wide = tape.clientWidth;
    const { x, half } = place();
    const ends = (n: number) => Math.round(clamp(n, 0, tape.scrollWidth - wide));
    if (!sliding) slot = x - tape.scrollLeft;
    // On its way from here on: a moment that is still out of the window is no reason to close
    clearTimeout(sliding);
    sliding = window.setTimeout(settle, 900);
    const now = innerWidth < 768;
    if (now && !sheet) was = on.lift();
    sheet = now;
    box.classList.toggle('sheet', sheet);
    tape.classList.toggle('sheeted', sheet);
    if (sheet) {
      box.style.left = box.style.top = box.style.maxHeight = '';
      tall = box.offsetHeight;
      const room = tape.clientHeight - tall; // the box ends where the tape does
      move(on.lift() + tape.offsetTop + (34 + room) / 2 - lineRest());
      return slide(ends(x - wide / 2));
    }
    const across = upright();
    const w = box.offsetWidth;
    const c = cardOf();
    const covered = (at: number) => across && at + half > left - 20 && at - half < left + w + 20;
    if (!stay) {
      const mid = c && (c.l + c.r) / 2 - x; // from its moment
      slot = clamp(slot, half + 24, wide - half - 24);
      left = c && !across ? clamp(slot + mid! - w / 2, EDGE, wide - EDGE - w) : aside(slot, half, mid && mid < 0 ? -1 : 1);
    }
    if (covered(slot)) slot = left - AWAY - half >= 24 ? left - AWAY - half : left + w + AWAY + half;
    const to = ends(x - slot);
    // At an end of the tape there may be no room to move: then the box does
    slot = x - to;
    if (covered(slot)) left = aside(slot, half);
    box.style.left = `${Math.round(left)}px`;
    slide(to);
  }

  /** The line from the moment to the box, drawn again on every move. `by`: how far up or down a hand has moved the axis. */
  function track(by = 0) {
    if (!here) return;
    const { x: at, half } = place();
    const x = at - tape.scrollLeft;
    if (!sliding && (x < -2 || x > tape.clientWidth + 2)) return close(true);
    if (by && !own && !sheet) {
      // The box goes along, as far as there is room
      growing?.end();
      box.classList.toggle('glide', !tape.matches('.drag,.live'));
      if (foot !== null) foot += by;
      const w = box.offsetWidth;
      if (upright() && x + half > left - 20 && x - half < left + w + 20) box.style.left = `${Math.round((left = aside(x, half)))}px`;
      follow();
    }
    const r = box.getBoundingClientRect();
    const y = lineY() + 0.5;
    const to = r.bottom < y ? r.bottom - 1 : r.top > y ? r.top + 1 : y;
    // Straight up or down where it can, else to the near corner
    const end = to !== y && x > r.left && x < r.right ? x : x < (r.left + r.right) / 2 ? r.left : r.right;
    line.setAttribute('d', `M${x} ${y}L${end} ${to}`);
  }
  /** Glides tell nothing of their steps: look for as long as they take. */
  function follow(until = performance.now() + 340) {
    cancelAnimationFrame(turn);
    turn = requestAnimationFrame(() => { track(); if (performance.now() < until && here) follow(until); });
  }

  /** Where it comes from and goes back to: its card, or a small square on the axis. */
  function origin(): DOMRect {
    const el = row && !group && deck.querySelector<HTMLElement>(`.c[data-id="${CSS.escape(row.id)}"]`);
    if (el) return el.getBoundingClientRect();
    return new DOMRect(place().x - tape.scrollLeft - 7, lineY() - 7, 15, 15);
  }
  /**
   * From one size to another. What is inside keeps the width it has when open and is only uncovered,
   * so no line of text breaks anew. The words of the card go before those of the box come, and its picture
   * grows into the first one inside.
   */
  function morph(small: DOMRect, back: boolean, done: () => void) {
    growing?.end();
    if (calm.matches) return done();
    const big = box.getBoundingClientRect();
    const card = (row && !group && deck.querySelector<HTMLElement>(`.c[data-id="${CSS.escape(row.id)}"]`)) || undefined;
    const face = card ? (card.cloneNode(true) as HTMLElement) : undefined;
    if (card && face) {
      face.className = `${card.className.replace(' from', '')} face`;
      face.removeAttribute('style');
      face.inert = true;
      box.append(face);
    }
    box.style.setProperty('--w', `${box.clientWidth}px`);
    box.classList.add('morph');
    const frame = (r: DOMRect) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const how = { duration: back ? 190 : 260, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' as const };
    const way = (a: Keyframe, b: Keyframe) => (back ? [b, a] : [a, b]);
    const thumb = card?.querySelector<HTMLImageElement>('.pics img');
    const full = (body.querySelector('.here') ?? body).querySelector<HTMLElement>('img:not(.x-emoji),video');
    // Measured while the box still has its full size
    const [t, c, f, b] = [thumb, card, full, body].map((e) => e?.getBoundingClientRect());
    const a = [box.animate(way(frame(small), frame(big)), how)];
    const fade = (el: Element, on: number, off: number) =>
      a.push(el.animate([{ opacity: on }, { opacity: on, offset: 0.3 * (on ? 0 : 1) }, { opacity: off, offset: on ? 0.35 : 0.8 }, { opacity: off }], { ...how, easing: 'linear' }));
    for (const el of box.children) if (el !== face) fade(el, back ? 1 : 0, back ? 0 : 1);
    if (face) fade(face, back ? 0 : 1, back ? 1 : 0);
    let flown: HTMLImageElement | undefined;
    if (thumb?.complete && thumb.naturalWidth && full && t && c && f && b) {
      if (f.width && f.top >= b.top - 1 && f.bottom <= b.bottom + 1) {
        flown = Object.assign(document.createElement('img'), { src: thumb.src, alt: '', className: 'flown' });
        document.body.append(flown);
        face!.querySelector('.pics')!.classList.add('left');
        full.style.visibility = 'hidden';
        // Until the large one has come, the small one stands in for it
        if (!back) full.style.background = `url("${CSS.escape(thumb.src)}") center/cover`;
        a.push(flown.animate(way(frame(new DOMRect(small.x + t.x - c.x, small.y + t.y - c.y, t.width, t.height)), frame(f)), how));
      }
    }
    const job = { a, end() {
      if (growing !== job) return;
      growing = undefined;
      a.forEach((x) => x.cancel());
      face?.remove();
      flown?.remove();
      if (flown) full!.style.visibility = '';
      box.classList.remove('morph');
      done();
    } };
    growing = job;
    a[0]!.onfinish = job.end;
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
    tape.classList.add('peeking', 'opened');
    on.light(new Set(row ? [row.id] : []));
  }
  function show(stay: boolean) {
    growing?.end();
    // Stepping, what was at the foot of the box stays there
    if (!stay) foot = null;
    else if (!sheet && foot === null) foot = box.getBoundingClientRect().bottom;
    box.classList.remove('glide');
    draw();
    box.hidden = false;
    here = true;
    deck.inert = true; // what has stepped back can be neither pointed at nor pressed, by keys either
    seat(stay);
    if (row) toHere(body); else body.scrollTop = 0;
    follow();
  }

  function start(x?: Row, xs?: Row[]) {
    growing?.end();
    [row, group] = [x, xs];
    const from = origin();
    show(false);
    morph(from, false, follow);
    box.focus({ preventScroll: true });
  }
  /** `now`: at once, when the place it came from is gone or on its way out. */
  function close(now = false) {
    if (!here) return;
    growing?.end();
    const held = box.contains(document.activeElement);
    const id = (group?.[0] ?? row)?.id;
    here = deck.inert = false;
    clearTimeout(sliding);
    sliding = 0;
    foot = null;
    line.setAttribute('d', '');
    pin.hidden = span.hidden = true;
    tape.classList.remove('peeking', 'sheeted');
    if (sheet) move(was);
    const done = () => {
      box.hidden = true;
      body.textContent = ''; // a video in it stops
      row = group = undefined;
      sheet = false;
      tape.classList.remove('opened');
      on.light(NONE);
      if (held && id) deck.querySelector<HTMLElement>(`button[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    };
    const to = now ? undefined : origin();
    if (to) to.y += sheet ? lineRest() - lineY() : 0; // the axis is still on its way back
    if (!to || to.right < 0 || to.left > innerWidth || to.bottom < tape.offsetTop || to.top > innerHeight) done();
    else morph(to, true, done);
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
  $('shut').onclick = () => close();
  $('closer').onclick = () => { const xs = group!; close(true); on.zoom(xs); };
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
  new ResizeObserver(() => { if (here && !growing && Math.abs(box.offsetHeight - tall) > 1) seat(true); }).observe(box);

  return { open: (x: Row) => start(x), openAll: (xs: Row[]) => start(undefined, xs), close, track, isOpen };
}
