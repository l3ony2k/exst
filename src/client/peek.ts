/**
 * What opens on the tape, by one rule: it grows out of the place that was pressed, and stays tied to it.
 *
 * A card becomes the box, and the box becomes the card again: the two are never seen together. It opens away
 * from the axis, out of the corner that is tied to it; the rest steps back.
 * One line ties it to its moment, from the first moment to the last: straight up or down from the axis, then one
 * bend to a corner. A box that fits on one side of the axis is held by the near corner at that side. One that is
 * too long for that stands across the axis, beside its moment, with a lane between the two: there the line goes
 * up, to the corner by the title, and is never on the axis or under the box.
 * A number on the axis opens as a list, which stays. One of the list opens beside it, at the end of a line of
 * its own, or, where there is no room, under its own line in the list.
 * On a narrow screen the box takes the half its card is in, above the axis or below it, as wide as the window.
 * The axis and the tape move only as far as it takes to keep the moment in view in what is left.
 */
import { parts, toNum, two } from '../days.ts';
import type { Row } from '../types.ts';
import { brief, covers, full, goLink, icon, mark, more, SRC, when } from '../view/render.ts';
import { esc, plural } from '../view/text.ts';
import { EASE, ease, IN, mix, OUT } from './motion.ts';
import { $, calm, clamp, toHere } from './shell.ts';

interface Deck {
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

const LANE = 20; // at least, between a moment and a box across the axis
const GAP = 48; // between the axis and a box on one side of it
const STEM = 24; // how far the line goes straight, before it bends
const APART = 48; // between a list and what is read from it
const EDGE = 12;
const UP = icon('M4 10l4-4 4 4');
const NONE: ReadonlySet<string> = new Set();
const dayName = (day: string, wd = false) => {
  const p = parts(toNum(day));
  return `${p.mon} ${two(p.day)}${wd ? ` ${p.wd}` : ''}`;
};

export function peek(tape: HTMLElement, deck: HTMLElement, axis: HTMLElement, on: Deck) {
  const box = $('peek');
  const body = $('db');
  const read = $('read');
  const text = $('rb');
  const [line, line2] = document.querySelectorAll<SVGPathElement>('#lead path') as unknown as [SVGPathElement, SVGPathElement];
  axis.insertAdjacentHTML('beforebegin', '<div id="span" hidden></div><div id="pin" hidden><span></span></div>');
  const span = $('span');
  const pin = $('pin');

  let row: Row | undefined; // what is read
  let group: Row[] | undefined; // or the rows of a number, newest first
  let sub: Row | undefined; // the one of them that is read beside the list
  let here = false; // open, or on its way there
  let locking = 0;
  let leaving = false; // on its way back
  let left = 0;
  let slot = 0; // where in the window its moment is, or will be
  let below = false; // which side of the axis
  let across = false; // or on both
  let side: 1 | -1 = 1; // then, on which side of its moment
  let lane = LANE; // and how far from it
  let turned = 0; // when it last changed that
  let foot: number | null = null; // while stepping, the buttons stay under the hand
  let was = 0; // the lift before one half was taken
  let sheet = false;
  let own = false; // the line is being moved from here
  let sliding = 0;
  let turn = 0;
  let glide: { from: number; t: number } | undefined; // stepping, the foot of the line goes along the axis

  const isOpen = () => here;
  const cardOf = () => (row && on.card(row.id)) || undefined;
  const cardEl = () => (row && deck.querySelector<HTMLElement>(`.c[data-id="${CSS.escape(row.id)}"]`)) || undefined;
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

  /** Up and down: on the side of its card if it fits there, else across the axis. */
  let tall = 0;
  function upright() {
    const high = tape.offsetTop + 34;
    const low = tape.offsetTop + tape.clientHeight - 10;
    const y = lineRest();
    box.style.maxHeight = `${low - high}px`;
    const h = (tall = box.offsetHeight);
    const c = cardOf();
    const over = h <= y - GAP - high;
    const under = h <= low - y - GAP;
    if (foot === null) below = c ? tape.offsetTop + (c.t + c.b) / 2 > y : !over && under;
    across = !(below ? under : over);
    // The corner of the card stays where it is, and the box opens away from the axis
    const want = foot !== null ? foot - h : c ? tape.offsetTop + (below ? c.t : c.b - h) : below ? y + GAP : y - GAP - h;
    const top = across ? clamp(foot !== null ? want : c ? tape.offsetTop + c.t : y - h / 2, high, Math.max(high, Math.min(low - h, y - 2 * GAP))) : below ? clamp(want, y + GAP, low - h) : clamp(want, high, y - GAP - h);
    box.style.top = `${Math.round(top)}px`;
  }
  /** A box across the axis stands beside its moment: on the side it is on, unless only the other has room. */
  function aside(x: number, half: number): number {
    const w = box.offsetWidth;
    const fits = (s: number) => (s > 0 ? tape.clientWidth - x : x) - half - (s === side ? lane : LANE) - EDGE >= w;
    if (!fits(side) && fits(-side)) { side = side > 0 ? -1 : 1; lane = LANE; }
    return side > 0 ? x + half + lane : x - half - lane - w;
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
    if (!sheet) box.classList.remove('over');
    tape.classList.toggle('sheeted', sheet);
    if (sheet) {
      across = false;
      const c = cardOf();
      const y = lineRest();
      // Stepping, it stays where it is, whichever side the next card is on
      if (!stay) below = !c || tape.offsetTop + (c.t + c.b) / 2 > y;
      box.classList.toggle('over', !below);
      box.style.left = box.style.top = box.style.maxHeight = '';
      tall = box.offsetHeight;
      const high = tape.offsetTop + (below ? 34 : box.offsetTop - tape.offsetTop + tall);
      const low = tape.offsetTop + tape.clientHeight - (below ? tall : 0);
      // Room for the line on the side of the box, and for the date on the other
      move(on.lift() + clamp(y, high + 30, low - 30) - y);
      slot = clamp(slot, half + EDGE + 30, wide - half - EDGE - 30);
      return slide(ends(x - slot));
    }
    const had = across;
    upright();
    if (!had || !stay) lane = LANE;
    const w = box.offsetWidth;
    const most = wide - EDGE - w;
    if (!stay) {
      slot = clamp(slot, half + 24, wide - half - 24);
      side = 1;
      const c = cardOf();
      if (across && c) {
        // Where its card is, or as little to a side as leaves its moment free
        const from = slot + c.l - x;
        const free = half + LANE;
        const [a, b] = [Math.max(from, slot + free), Math.min(from, slot - free - w)];
        side = b < EDGE || (a <= most && a - from <= from - b) ? 1 : -1;
        lane = (side > 0 ? Math.min(a, Math.max(most, slot + free)) - slot : slot - w - Math.max(b, Math.min(EDGE, slot - free - w))) - half;
      }
      const near = slot + STEM > most ? slot - STEM - w : slot + STEM;
      left = across ? aside(slot, half) : clamp(c ? slot + c.l - x : near, EDGE, most);
    }
    if (across) {
      // The lane is kept free, by moving the tape if need be
      left = clamp(left, EDGE, most);
      const at = (s: 1 | -1) => (s > 0 ? left - lane - half : left + w + lane + half);
      const ok = (s: 1 | -1) => at(s) >= half + EDGE && at(s) <= wide - half - EDGE;
      if (stay) side = slot < left + w / 2 ? 1 : -1;
      if (!ok(side)) lane = LANE;
      if (!ok(side) && ok(side > 0 ? -1 : 1)) side = side > 0 ? -1 : 1;
      slot = at(side);
    }
    const to = ends(x - slot);
    // At an end of the tape there may be no room to move: then the box does
    slot = x - to;
    if (across) left = aside(slot, half);
    box.style.left = `${Math.round(left)}px`;
    slide(to);
  }


  /** Growing and shrinking boxes. */
  interface Job { a: Animation[]; back: boolean; big: DOMRect; end: () => void }
  const jobs = new Map<HTMLElement, Job>();
  const settleBox = (el: HTMLElement) => jobs.get(el)?.end();
  /** How far a box has come, from the place it grows out of, 0, to its own, 1. */
  function grown(el: HTMLElement): number {
    const job = jobs.get(el);
    if (!job) return 1;
    const p = job.a[0]!.effect!.getComputedTiming().progress ?? 1;
    return job.back ? 1 - p : p;
  }

  /** Which corner the line leads to, and how: these change over a moment, never at once. */
  interface Hold { u: number; v: number; a: number }
  let hold: { from: Hold; to: Hold; t: number } | undefined;
  function held(to: Hold): Hold {
    const now = performance.now();
    const at = (h: NonNullable<typeof hold>): Hold => {
      const k = calm.matches ? 1 : ease((now - h.t) / 240);
      return { u: mix(h.from.u, h.to.u, k), v: mix(h.from.v, h.to.v, k), a: mix(h.from.a, h.to.a, k) };
    };
    if (!hold) hold = { from: to, to, t: now };
    else if (hold.to.u !== to.u || hold.to.v !== to.v || hold.to.a !== to.a) {
      hold = { from: at(hold), to, t: now };
      follow();
    }
    return at(hold);
  }

  /** The lines, drawn again on every move. `by`: how far up or down a hand has moved the axis. */
  function track(by = 0) {
    if (!here && !leaving) return;
    const { x: at, half } = place();
    let x = at;
    if (glide) {
      const k = (performance.now() - glide.t) / 280;
      if (k < 1) x = mix(glide.from, at, ease(k));
      else glide = undefined;
    }
    if (row) pin.style.left = `${x}px`;
    x -= tape.scrollLeft;
    const still = here && !sliding && !glide;
    if (still && (x < -2 || x > tape.clientWidth + 2)) return close(true);
    if (by && !own && !sheet && here) {
      // The box goes along, as far as there is room
      settleBox(box);
      if (foot !== null) foot += by;
      const was = across;
      upright();
      if (across !== was) {
        turned = performance.now();
        lane = LANE;
        side = x < left + box.offsetWidth / 2 ? 1 : -1;
      }
      if (sub) beside();
      follow();
    }
    if (still && !sheet && !jobs.has(box)) {
      if (across) {
        // Across the axis it goes along sideways too, or it would come to lie on its moment
        const was = side;
        left = aside(x, half);
        if (side !== was) { turned = performance.now(); follow(); }
        box.style.left = `${Math.round(left)}px`;
        if (sub) beside();
      }
      box.classList.toggle('glide', performance.now() - turned < 300 || (by !== 0 && !tape.matches('.drag,.live')));
    }
    const now = box.getBoundingClientRect();
    const y = lineY() + 0.5;
    const end = jobs.get(box)?.big ?? now;
    // To the left corner, as with a card. To the right one only when the moment has left the box on that side.
    // It takes a little more to change back, so that a hand that trembles does not make it jump
    const past = x > end.right - (hold?.to.u === 1 ? 4 : 0);
    // On a narrow screen the box is as wide as the window: straight down to it
    const far = sheet ? x / end.width : across ? (side > 0 ? 0 : 1) : past ? 1 : 0;
    const to = { u: far, v: across || below ? 0 : 1, a: across ? 1 : 0 };
    if (sheet) hold = undefined;
    let { u, v, a } = held(to);
    // The date is where neither the line nor the box is
    pin.classList.toggle('up', below && !across);
    pin.classList.toggle('l', across && side > 0);
    pin.classList.toggle('r', across && side < 0);
    // While it grows, the line of the card turns into this one: that has a small foot, and leads to the left corner
    const p = grown(box);
    const c = p < 1 ? cardOf() : undefined;
    const way = c && (c.t + c.b) / 2 > parseFloat(axis.style.top) + on.lift() ? 1 : -1;
    u = mix(c ? 0 : 0.5, u, p);
    v = mix(c ? (way > 0 ? 0 : 1) : 0.5, v, p);
    // To the middle of the frame, which is two pixels wide
    const cx = now.left + 1 + u * (now.width - 2);
    const cy = now.top + 1 + v * (now.height - 2);
    const near = Math.sign(cy - y) * Math.min(STEM, Math.abs(cy - y) / 2);
    const along = -Math.max(12, y - cy - Math.abs(cx - x)); // up along the box, and over to it at half a right angle
    const bend = mix(c ? way * 8 : 0, mix(near, along, a), p);
    line.setAttribute('d', `M${x} ${y}V${y + bend}L${cx} ${cy}`);
    // Both dim together on the way back to the card, which is bright already when it is pressed
    const tie = leaving ? `color-mix(in srgb,var(--lok-text) ${Math.round(100 * p)}%,var(--lok-line-outer))` : '';
    for (const e of [line, box]) e.style.setProperty('--tie', tie);
    track2(now);
  }
  /** From the line of the list to what is read from it. */
  function track2(list: DOMRect) {
    const from = !read.hidden && body.querySelector('.item.beside');
    if (!from) return line2.setAttribute('d', '');
    const r = from.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    const t = read.getBoundingClientRect();
    const right = t.left + t.width / 2 > list.left + list.width / 2;
    const y = clamp((r.top + r.bottom) / 2, b.top, b.bottom);
    const x = right ? list.right : list.left;
    // To the near corner at the top, as beside the thread
    line2.setAttribute('d', `M${x} ${y}h${right ? 8 : -8}L${right ? t.left : t.right} ${mix((t.top + t.bottom) / 2, t.top + 1, grown(read))}`);
  }
  /** Glides tell nothing of their steps: look for as long as they take. */
  function follow(until = performance.now() + 360) {
    cancelAnimationFrame(turn);
    turn = requestAnimationFrame(() => { track(); if (performance.now() < until && (here || leaving)) follow(until); });
  }

  /** Where the box comes from and goes back to: its card, or a small square on the axis. */
  const origin = () => cardEl()?.getBoundingClientRect() ?? new DOMRect(place().x - tape.scrollLeft - 7, lineY() - 7, 15, 15);
  /**
   * From one size to another. What is inside keeps the width it has when open and is only uncovered,
   * so no line of text breaks anew. The words of a card go before those of the box come, and its picture
   * grows into the first one inside.
   */
  function morph(el: HTMLElement, small: DOMRect, back: boolean, done: () => void, card?: HTMLElement) {
    settleBox(el);
    if (calm.matches) return done();
    const big = el.getBoundingClientRect();
    const face = card ? (card.cloneNode(true) as HTMLElement) : undefined;
    if (card && face) {
      face.className = `${card.className.replace(' from', '')} face`;
      face.removeAttribute('style');
      face.inert = true;
      el.append(face);
    }
    el.style.setProperty('--w', `${el.clientWidth}px`);
    el.classList.add('morph');
    const frame = (r: DOMRect) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const how = { duration: back ? OUT : IN, easing: EASE, fill: 'both' as const };
    const way = (a: Keyframe, b: Keyframe) => (back ? [b, a] : [a, b]);
    const thumb = card?.querySelector<HTMLImageElement>('.pics img');
    const large = card && (body.querySelector('.here') ?? body).querySelector<HTMLElement>('img:not(.x-emoji),video');
    // Measured while the box still has its full size
    const [t, c, f, b] = [thumb, card, large, body].map((e) => e?.getBoundingClientRect());
    const a = [el.animate(way(frame(small), frame(big)), how)];
    const fade = (what: Element, on: number, off: number) =>
      a.push(what.animate([{ opacity: on }, { opacity: on, offset: on ? 0 : 0.3 }, { opacity: off, offset: on ? 0.35 : 0.8 }, { opacity: off }], { ...how, easing: 'linear' }));
    for (const what of el.children) if (what !== face) fade(what, back ? 1 : 0, back ? 0 : 1);
    if (face) fade(face, back ? 0 : 1, back ? 1 : 0);
    let flown: HTMLImageElement | undefined;
    if (thumb?.complete && thumb.naturalWidth && large && t && c && f?.width && b && f.top >= b.top - 1 && f.bottom <= b.bottom + 1) {
      flown = Object.assign(document.createElement('img'), { src: thumb.src, alt: '', className: 'flown' });
      document.body.append(flown);
      face!.querySelector('.pics')!.classList.add('left');
      large.style.visibility = 'hidden';
      // Until the large one has come, the small one stands in for it
      if (!back) large.style.background = `url("${CSS.escape(thumb.src)}") center/cover`;
      a.push(flown.animate(way(frame(new DOMRect(small.x + t.x - c.x, small.y + t.y - c.y, t.width, t.height)), frame(f)), how));
    }
    const job: Job = { a, back, big, end() {
      if (jobs.get(el) !== job) return;
      jobs.delete(el);
      a.forEach((x) => x.cancel());
      face?.remove();
      flown?.remove();
      if (flown) large!.style.visibility = '';
      el.classList.remove('morph');
      done();
    } };
    jobs.set(el, job);
    a[0]!.onfinish = job.end;
  }

  function draw() {
    const xs = group;
    $('step').hidden = !!xs;
    $('closer').hidden = !xs || !on.canZoom();
    box.classList.toggle('list', !!xs);
    pin.style.top = span.style.top = axis.style.top;
    span.hidden = !xs;
    if (row) {
      $('dt').innerHTML = titleOf(row);
      body.dataset.row = row.id;
      body.innerHTML = full(row);
      $('way').innerHTML = goLink(row, 'x-bar');
      $<HTMLButtonElement>('older').disabled = !on.next(row, 1);
      $<HTMLButtonElement>('newer').disabled = !on.next(row, -1);
    } else {
      const [a, b] = [xs!.at(-1)!.day, xs![0]!.day];
      $('dt').textContent = `${plural(xs!.length, 'trace')}, ${dayName(a)}${a === b ? '' : ` to ${dayName(b)}`}`;
      delete body.dataset.row;
      body.innerHTML = xs!.map((x, i) => {
        const pic = covers(x)[0];
        return `<div class="item" data-row="${esc(x.id)}"><button type="button" class="one" data-n="${i}" aria-expanded="false"><small>${a === b ? when(x).slice(11) : dayName(x.day)}</small>${mark(x.source)}<span>${brief(x)}</span>${more(x)}${pic ? `<img src="${esc(pic)}" alt="" loading="lazy">` : ''}${UP}</button><div class="under"><div></div></div></div>`;
      }).join('');
      $('way').innerHTML = '';
      const [l, r] = [on.x(xs!.at(-1)!), on.x(xs![0]!)];
      span.style.left = `${l - 4}px`;
      span.style.width = `${r - l + 8}px`;
    }
    dot(row);
    tape.classList.add('peeking', 'opened');
    on.light(new Set(row ? [row.id] : []));
  }
  const titleOf = (x: Row) => `${mark(x.source)}${SRC[x.source].name}, ${when(x)}`;
  /** The moment of what is read, on the axis. */
  function dot(x?: Row) {
    pin.hidden = !x;
    if (!x) return;
    pin.style.left = `${on.x(x)}px`;
    pin.firstElementChild!.textContent = dayName(x.day, true);
  }
  function show(stay: boolean) {
    settleBox(box);
    // Stepping, what was at the foot of the box stays there
    if (!stay) foot = null;
    else if (!sheet && foot === null) foot = box.getBoundingClientRect().bottom;
    box.classList.remove('glide');
    draw();
    box.hidden = false;
    here = true;
    // What has stepped back can be neither pointed at nor pressed, by keys either. This touches every card, so it
    // waits for the box to be there; until then a press closes the box, wherever it lands
    clearTimeout(locking);
    locking = setTimeout(() => { deck.inert = here; }, IN + 60);
    seat(stay);
    if (row) toHere(body); else body.scrollTop = 0;
    follow();
  }

  function start(x?: Row, xs?: Row[]) {
    settleBox(box);
    [row, group] = [x, xs];
    hold = undefined;
    turned = 0;
    const from = origin();
    show(false);
    morph(box, from, false, follow, cardEl());
    track();
    box.focus({ preventScroll: true });
  }
  /** `now`: at once, when the place it came from is gone or on its way out. */
  function close(now = false) {
    if (!here) return;
    settleBox(box);
    shut(true);
    const inside = box.contains(document.activeElement);
    const id = (group?.[0] ?? row)?.id;
    here = false;
    clearTimeout(locking);
    clearTimeout(sliding);
    sliding = 0;
    foot = null;
    glide = undefined;
    span.hidden = pin.hidden = true;
    tape.classList.remove('peeking', 'sheeted');
    if (sheet) move(was);
    const done = () => {
      leaving = false;
      deck.inert = false;
      line.setAttribute('d', '');
      box.hidden = true;
      body.textContent = ''; // a video in it stops
      row = group = undefined;
      sheet = false;
      tape.classList.remove('opened');
      on.light(NONE);
      if (inside && id) deck.querySelector<HTMLElement>(`button[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    };
    const to = now ? undefined : origin();
    if (to) to.y += sheet ? lineRest() - lineY() : 0; // the axis is still on its way back
    if (!to || to.right < 0 || to.left > innerWidth || to.bottom < tape.offsetTop || to.top > innerHeight) return done();
    leaving = true;
    morph(box, to, true, done, cardEl());
    follow();
  }

  /** Beside the list there is room to read, once both have moved over: how far, or null. */
  function roomBeside(): number | null {
    if (sheet) return null;
    const w = box.offsetWidth;
    const way = left > slot ? 1 : -1; // on the far side of the list from its moment
    const over = Math.max(0, way > 0 ? left + w + APART + w + EDGE - tape.clientWidth : EDGE - (left - APART - w));
    const { x, half } = place();
    const to = slot - way * over;
    if (to - half < EDGE || to + half > tape.clientWidth - EDGE) return null;
    if (over && (x - to < 0 || x - to > tape.scrollWidth - tape.clientWidth)) return null; // an end of the tape
    return way * over;
  }
  /** What is read, by the line of the list it belongs to. */
  function beside() {
    const item = body.querySelector('.item.beside')!;
    const w = box.offsetWidth;
    const high = tape.offsetTop + 34;
    const low = tape.offsetTop + tape.clientHeight - 10;
    read.style.maxHeight = `${low - high}px`;
    const r = item.getBoundingClientRect();
    // The list may still be on its way: its place is where it is going
    const y = parseFloat(box.style.top) + (r.top + r.bottom) / 2 - box.getBoundingClientRect().top;
    read.style.left = `${Math.round(left > slot ? left + w + APART : left - APART - w)}px`;
    read.style.top = `${Math.round(clamp(y - 60, high, low - read.offsetHeight))}px`;
  }
  function pick(item: HTMLElement) {
    const x = group![Number(item.querySelector<HTMLElement>('.one')!.dataset.n)]!;
    const button = item.querySelector('.one')!;
    if (item.classList.contains('beside')) return shut();
    const shift = item.classList.contains('open') ? null : roomBeside();
    if (shift === null) {
      const open = item.classList.toggle('open');
      const under = item.querySelector('.under > div')!;
      button.setAttribute('aria-expanded', String(open));
      if (open) under.innerHTML = `<div class="pad">${full(x)}</div>${goLink(x, 'x-bar')}`;
      else setTimeout(() => { if (!item.classList.contains('open')) under.textContent = ''; }, 240);
      return;
    }
    settleBox(box);
    settleBox(read);
    const first = read.hidden;
    body.querySelector('.item.beside')?.classList.remove('beside');
    body.querySelector('.one[aria-expanded=true]')?.setAttribute('aria-expanded', 'false');
    item.classList.add('beside');
    button.setAttribute('aria-expanded', 'true');
    sub = x;
    $('rt').innerHTML = titleOf(x);
    text.dataset.row = x.id;
    text.innerHTML = full(x);
    $('rw').innerHTML = goLink(x, 'x-bar');
    dot(x);
    if (shift) {
      left -= shift;
      slot -= shift;
      box.classList.add('glide');
      box.style.left = `${Math.round(left)}px`;
      slide(Math.round(place().x - slot));
    }
    read.hidden = false;
    beside();
    toHere(text);
    if (first) {
      const r = item.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      morph(read, new DOMRect(b.left + 2, r.top, b.width - 4, r.height), false, follow);
    }
    track();
    follow();
  }
  /** Puts away what is read beside the list; the list stays. */
  function shut(now = false) {
    const item = body.querySelector<HTMLElement>('.item.beside');
    if (!sub || !item) return;
    settleBox(read);
    sub = undefined;
    dot();
    const done = () => {
      read.hidden = true;
      text.textContent = '';
      item.classList.remove('beside');
      line2.setAttribute('d', '');
    };
    item.querySelector('.one')!.setAttribute('aria-expanded', 'false');
    if (now) return done();
    if (read.contains(document.activeElement)) item.querySelector<HTMLElement>('.one')!.focus({ preventScroll: true });
    const r = item.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    morph(read, new DOMRect(b.left + 2, r.top, b.width - 4, r.height), true, done);
    follow();
  }

  async function step(s: 1 | -1) {
    const from = row;
    if (!from) return;
    const to = await on.fetch(from, s);
    if (!to || row !== from) return; // closed or gone on, in the meantime
    const x = on.x(from);
    row = to;
    if (!calm.matches && Math.abs(on.x(to) - x) < tape.clientWidth * 2) glide = { from: x, t: performance.now() };
    show(true);
    track();
  }
  $('older').onclick = () => step(1);
  $('newer').onclick = () => step(-1);
  $('shut').onclick = () => close();
  $('rs').onclick = () => shut();
  $('closer').onclick = () => { const xs = group!; close(true); on.zoom(xs); };
  body.addEventListener('click', (e) => {
    const item = (e.target as Element).closest('.one')?.closest<HTMLElement>('.item');
    if (item) pick(item);
  });
  body.addEventListener('scroll', () => { if (sub) track(); }, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !here || document.querySelector('dialog[open],.lok-menu:popover-open')) return;
    if (sub) shut(); else close();
  });
  // Opening a fold, a line of a list or the rest of the songs changes the height
  new ResizeObserver(() => {
    if (!here || jobs.has(box) || Math.abs(box.offsetHeight - tall) <= 1) return;
    if (group && sheet) return;
    seat(true);
  }).observe(box);
  new ResizeObserver(() => { if (sub && !jobs.has(read)) { beside(); track(); } }).observe(read);

  return { open: (x: Row) => start(x), openAll: (xs: Row[]) => start(undefined, xs), close, track, isOpen };
}
