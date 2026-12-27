import { DAY, OFFSET, parts, toDay, toNum, two } from '../days.ts';
import type { Row } from '../types.ts';
import { briefLong, chain, covers, more, opened, SRC, mark } from '../view/render.ts';
import { barTop, type Block, counts } from '../view/calendar.ts';
import { esc } from '../view/text.ts';
import { all as all_, have, isPicked, list, load, loaded, lost, monthOf, onLoad, picked, rowOf, START, TODAY } from './data.ts';
import { fling, glide, halt, leap, pace, still, twin } from './leap.ts';
import { peek } from './peek.ts';
import { $, clamp, hint, setWhere, shell, dayName } from './shell.ts';

const tape = $('tape');
const inn = $('in');
const map = $('map');
const CARD = 88, GAP = 14, ROOM = 27, PAD = 40;
const TOP = 32; // the names of the months
const FOOT = 44; // the scales
const KEEP = 90; // how near the line may come to an edge
const LANE = CARD + GAP;
const DAYS = TODAY - START + 1;
const RANK = { blog: 0, status: 1, arena: 2, neodb: 3, fediverse: 4, bluesky: 4, music: 9 };
let px = 48; // one day
interface Placed { x: Row; /** its moment */ l: number; /** its card */ c: number; below: boolean; k: number }
let cards: Placed[] = [];
let marks: { xs: Row[]; l: number }[] = [];
let markOf = new Map<string, Row[]>();
let width = 210;
let lift = 0; // how far the line is moved from the middle, to see cards further out
let axis = 0;
let near = 1; // how many lanes are in view on each side, with the line in the middle
let wide = 0, room = 0; // the window of the tape, measured once: asking on every frame makes the browser lay out again
let W = 0;
let from = -1;

const dayX = (d: number) => (d - START) * px + PAD;
const X = (x: Row) => ((x.at + OFFSET) / DAY - START) * px + PAD;

/**
 * Gives every row that is here its place, by one rule at every scale. First straight over its moment,
 * in a lane in view; then aside, on a slanted line; then in the lanes further out, which come into view
 * by moving the line. What still has no room is a mark on the line, and marks that touch are one, with a number.
 * `stay`: cards in view keep their places, and what has come since fits in around them.
 */
function layout(stay = false) {
  const [a, b] = [tape.scrollLeft - 400, tape.scrollLeft + wide + 400];
  const kept = stay ? cards.filter((p) => p.c + width > a && p.c < b) : [];
  room = tape.clientHeight;
  wide = tape.clientWidth;
  axis = Math.round(room / 2) + 8;
  width = innerWidth < 768 ? 180 : 210;
  W = DAYS * px + width + 80;
  inn.style.width = `${W}px`;
  near = Math.max(1, Math.floor((axis - TOP - ROOM) / LANE));
  const far = Math.max(near, Math.floor((room - KEEP - TOP - ROOM) / LANE));
  const step = width + 12;
  // Taken places, by lane, in boxes one card wide: only the ones close by have to be looked at
  const lanes = [0, 1].map(() => Array.from({ length: far }, () => new Map<number, number[]>()));
  const take = (s: number, k: number, c: number) => {
    const i = Math.floor(c / step);
    const at = lanes[s]![k]!.get(i);
    if (at) at.push(c); else lanes[s]![k]!.set(i, [c]);
  };
  cards = kept;
  for (const p of kept) take(Number(p.below), p.k, p.c);
  const has = new Set(kept.map((p) => p.x.id));
  const left: Row[] = [];
  const rows = loaded().filter((x) => x.source !== 'music' && isPicked(x) && !has.has(x.id)).sort((a, b) => RANK[a.source] - RANK[b.source] || b.at - a.at);
  for (const x of rows) {
    const l = X(x);
    const own = x.source === 'neodb' || x.source === 'arena' ? 1 : 0;
    let best: { s: number; k: number; c: number; cost: number } | undefined;
    if (!x.gone) for (const s of picked.size ? [own, 1 - own] : [own]) {
      for (let k = 0; k < far; k++) {
        // The further out, the further aside: lines keep a slope that can be followed
        const reach = Math.min(2 * step, (ROOM + k * LANE) * 1.6);
        const close: number[] = [];
        for (let i = Math.floor((l - reach) / step) - 1; i <= Math.floor((l + reach) / step) + 1; i++) {
          for (const o of lanes[s]![k]!.get(i) ?? []) if (Math.abs(o - l) < step + reach) close.push(o);
        }
        for (const c of [l, ...close.flatMap((o) => [o - step, o + step])]) {
          const aside = Math.abs(c - l);
          if (aside > reach || c < 8 || c > W - width - 8) continue;
          const cost = (k < near ? 0 : 1000) + (aside ? 100 + aside / 4 : 0) + k * 10 + (s === own ? 0 : 5);
          if (best && best.cost <= cost) continue;
          if (!close.some((o) => Math.abs(o - c) < step - 0.01)) best = { s, k, c, cost };
        }
      }
    }
    if (best) {
      take(best.s, best.k, best.c);
      cards.push({ x, l, c: best.c, below: best.s === 1, k: best.k });
    } else left.push(x);
  }
  marks = [];
  for (const x of left.sort((a, b) => b.at - a.at)) {
    const l = X(x);
    const last = marks.at(-1);
    if (last && last.l - l < 22) last.xs.push(x);
    else marks.push({ xs: [x], l });
  }
  markOf = new Map(marks.map((m) => [m.xs[0]!.id, m.xs]));
  paint(true);
}
/** Outlines for a month that is not here yet, in the lanes in view, as many as fit without touching. */
function ghosts(b: Block): { l: number; top: number }[] {
  const ends = [0, 1].map(() => Array<number>(near).fill(-Infinity));
  const out: { l: number; top: number }[] = [];
  for (const { d } of [...b.days].reverse()) {
    for (const [s, days] of all_) {
      if (s === 'music' || !days.has(d) || (picked.size && !picked.has(s))) continue;
      const below = s === 'neodb' || s === 'arena';
      const l = Math.round(dayX(d) + px / 2);
      const k = ends[Number(below)]!.findIndex((end) => end <= l);
      if (k < 0) continue;
      ends[Number(below)]![k] = l + width + 12;
      out.push({ l, top: below ? axis + ROOM + k * LANE : axis - ROOM - CARD - k * LANE });
    }
  }
  return out;
}
const topOf = (p: Placed) => (p.below ? axis + ROOM + p.k * LANE : axis - ROOM - CARD - p.k * LANE);

/** How far the line may move here: as far as the cards around need, and no further. */
function range(): [number, number] {
  const a = tape.scrollLeft - width;
  const b = a + wide + 2 * width;
  let low = 0, high = 0;
  for (const p of cards) {
    if (p.c < a || p.c > b) continue;
    if (p.below) low = Math.min(low, room - FOOT - topOf(p) - CARD);
    else high = Math.max(high, TOP - topOf(p));
  }
  return [low, high];
}
function hold(to = lift, free = false) {
  // It stays where it was put: only a hand moves it, further out or back
  const before = lift;
  const [low, high] = range();
  const a = tape.scrollLeft; // read before anything is changed
  lift = free ? to : clamp(to, Math.min(low, lift), Math.max(high, lift));
  const mid = $('mid');
  mid.hidden = Math.abs(lift) < 2;
  mid.style.top = `${Math.round(tape.offsetTop + axis + lift)}px`;
  inn.style.setProperty('--lift', `${Math.round(lift)}px`);
  box.track(lift - before);
  // Cards that are out of sight, up and down
  const b = a + wide;
  const out = [0, 0];
  for (const p of cards) {
    if (p.c + width < a || p.c > b) continue;
    const middle = topOf(p) + CARD / 2 + lift;
    if (middle < 0) out[0]!++;
    else if (middle > room) out[1]!++;
  }
  for (const [i, id] of ['up', 'down'].entries()) {
    if (out[i] === told[i]) continue;
    told[i] = out[i]!;
    $(id).hidden = !out[i];
    $(id).querySelector('span')!.textContent = `${out[i]} more`;
  }
}
const told = [-1, -1];
$('up').onclick = () => hold(range()[1]);
$('down').onclick = () => hold(range()[0]);
$('mid').onclick = () => hold(0);

/** Asks for the months in view, once the tape rests a moment. */
let timer = 0;
function want() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const low = Math.floor((tape.scrollLeft - 700 - PAD) / px) + START;
    const high = low + Math.ceil((tape.clientWidth + 1400) / px);
    for (const b of list()) if (b.days[0]!.d >= low && b.days.at(-1)!.d <= high && !have(b.key)) load(b.key).catch(() => {});
  }, 90);
}
// Months that arrive one after the other are laid out together: those in view wait a moment for each other
let arrived: Promise<void> | undefined;
let last = 0;
const missing = () => {
  const [a, b] = [START + (tape.scrollLeft - PAD) / px, START + (tape.scrollLeft + wide - PAD) / px];
  return list().some((m) => m.days[0]!.d >= a && m.days.at(-1)!.d <= b && !have(m.key) && !lost.has(m.key));
};
onLoad(() => {
  arrived ??= new Promise((done) => {
    const since = performance.now();
    const put = () => {
      if (missing() && performance.now() - since < 350) return void setTimeout(put, 50);
      requestAnimationFrame(() => {
        arrived = undefined;
        last = performance.now();
        layout(true);
        done();
      });
    };
    setTimeout(put, Math.max(0, 200 - (performance.now() - last)));
  });
});

// What is drawn, by name. Moving on only takes away what has left and adds what has come: the rest,
// pictures and all, stays as it is.
inn.innerHTML = '<div id="ticks"></div><div id="deck"><svg aria-hidden="true"></svg><div id="dim"></div><div id="axis"></div></div>';
const [ticks, deck] = [...inn.children] as [HTMLElement, HTMLElement];
const [lines, , axisLine] = [...deck.children] as [SVGElement, HTMLElement, HTMLElement];
const live = new Map<string, Element>();
const looks = new Map<string, string>(); // what each was drawn from: drawn again only when that has changed

let lit: ReadonlySet<string> = new Set();
function light() {
  for (const el of deck.querySelectorAll('.from')) el.classList.remove('from');
  for (const id of lit) for (const kind of 'cl') live.get(kind + id)?.classList.add('from');
}

/** `all`: places may have changed, even where the tape has not moved. */
function paint(all = false) {
  const a = tape.scrollLeft;
  const w = wide;
  hold();
  frame();
  setWhere(day());
  const chunk = Math.floor(a / 400);
  if (chunk === from && !all) return;
  from = chunk;
  want();
  if (all) axisLine.style.top = `${axis}px`;
  const lo = chunk * 400 - 700;
  const hi = lo + w + 1800;
  const seen = (l: number) => l > lo && l < hi;
  const keep = new Set<string>();
  const add = ['', '', '']; // ticks, deck, lines
  const put = (layer: number, key: string, look: string, html: () => string) => {
    keep.add(key);
    if (looks.get(key) === look) return;
    live.get(key)?.remove();
    looks.set(key, look);
    add[layer] += html();
  };
  const music = !picked.size || picked.has('music') ? all_.get('music')! : undefined;
  for (let d = Math.max(START, START + Math.floor((lo - PAD) / px)); d <= TODAY; d++) {
    const l = dayX(d);
    if (l > hi) break;
    const p = parts(d);
    if (p.day === 1 && (px > 5 || !p.m)) put(0, `t${d}`, `${l} ${px}`, () => `<div class="t${p.m ? '' : ' y'}" data-key="t${d}" style="left:${l}px"><span>${p.m ? p.mon : p.y}</span></div>`);
    else if (px > 40 && p.wd === 'Mon') put(0, `t${d}`, `${l} ${px}`, () => `<div class="t week" data-key="t${d}" style="left:${l}px"><span>${p.mon} ${two(p.day)}</span></div>`);
    const plays = music?.get(d);
    if (!plays) continue;
    const t = 3 + Math.min(20, plays * 0.5);
    put(1, `w${d}`, `${l} ${axis} ${px}`, () => `<i class="w" data-key="w${d}" data-m="${d}" style="left:${l + px * 0.2}px;top:${axis - t}px;height:${t * 2}px;width:${Math.max(1, px * 0.6)}px"></i>`);
    if (picked.size === 1 && px > 5) put(1, `m${d}`, `${l} ${axis}`, () => `<button class="p" data-key="m${d}" data-id="music:${toDay(d)}" aria-label="Music, ${toDay(d)}" style="left:${l + px / 2}px;top:${axis}px"></button>`);
  }
  // Months on their way: how much there will be is known already, so it is there in outline
  const [first, last] = [START + (lo - PAD) / px, START + (hi - PAD) / px];
  for (const b of list()) {
    if (b.days[0]!.d < first || b.days.at(-1)!.d > last || have(b.key)) continue;
    ghosts(b).forEach((g, i) => put(1, `g${b.key} ${i}`, `${g.l} ${g.top}`, () => `<i class="ghost" data-key="g${b.key} ${i}" style="left:${g.l}px;top:${g.top}px"></i>`));
  }
  for (const c of cards) {
    if (!seen(c.c)) continue;
    const { x, l, below } = c;
    const top = topOf(c);
    const id = esc(x.id);
    const look = `${l} ${c.c} ${top} ${axis} ${opened.has(x.id)}`;
    put(2, `l${x.id}`, look, () => {
      const [sx, cx] = [Math.round(l) + 0.5, Math.round(c.c) + 0.5];
      return `<path data-key="l${id}" d="M${sx} ${axis}V${below ? axis + 8 : axis - 8}L${cx} ${below ? top : top + CARD}"/>`;
    });
    put(1, `c${x.id}`, look, () => {
      const p = parts(Math.floor((x.at + OFFSET) / DAY));
      const pics = covers(x);
      const over = x.pile ? 0 : pics.length - 4;
      return `<button class="c s-${x.source}${x.pile ? ' pile' : ''}" data-key="c${id}" data-id="${id}" aria-label="${SRC[x.source].name}, ${x.day}${x.more ? `, ${x.more + 1} posts` : ''}" style="left:${Math.round(c.c)}px;top:${top}px">${chain(x)}<span class="tx"><small>${mark(x.source)}${pics.length ? '' : `${SRC[x.source].name} `}${p.mon} ${two(p.day)}${more(x)}</small><span class="b">${briefLong(x)}</span></span>${pics.length ? `<span class="pics n${Math.min(pics.length, 4)}">${pics.slice(0, 4).map((s) => `<img src="${esc(s)}" alt="" draggable="false" decoding="async">`).join('')}${over > 0 ? `<b>+${over}</b>` : ''}</span>` : ''}</button>`;
    });
  }
  for (const { xs, l } of marks) {
    if (!seen(l)) continue;
    const x = xs[0]!;
    put(1, `p${x.id}`, `${l} ${xs.length} ${axis}`, () => xs.length > 1
      ? `<button class="p many" data-key="p${esc(x.id)}" data-k="${esc(x.id)}" data-id="${esc(x.id)}" aria-label="${xs.length} more, from ${x.day} back" style="left:${l}px;top:${axis}px">${xs.length}</button>`
      : `<button class="p${x.gone ? ' gone' : ''}" data-key="p${esc(x.id)}" data-k="${esc(x.id)}" data-id="${esc(x.id)}" aria-label="${SRC[x.source].name}, ${x.day}" style="left:${l}px;top:${axis}px"></button>`);
  }
  for (const [key, el] of live) if (!keep.has(key)) { el.remove(); live.delete(key); looks.delete(key); }
  [ticks, deck, lines].forEach((box, i) => {
    if (!add[i]) return;
    const last = box.lastElementChild;
    box.insertAdjacentHTML('beforeend', add[i]!);
    for (let el = last ? last.nextElementSibling : box.firstElementChild; el; el = el.nextElementSibling) live.set((el as HTMLElement).dataset.key!, el);
  });
  if (lit.size) light();
}
// What a mark or a bar stands for, before it is opened
inn.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse' || down || box.isOpen()) return;
  const on = (e.target as Element).closest<HTMLElement>('.p,.w');
  if (!on) return hint(null);
  const { k, m } = on.dataset;
  if (k) {
    const xs = markOf.get(k)!;
    const [a, b] = [xs.at(-1)!.day, xs[0]!.day];
    return hint(on, a === b ? a : `${a} to ${b}`, xs);
  }
  const day = m ? toDay(Number(m)) : on.dataset.id!.slice(6);
  const x = rowOf(`music:${day}`);
  hint(on, day, x ? [x] : []);
});
inn.addEventListener('pointerleave', () => hint(null));
/** A card and its line light up together. */
for (const type of ['pointerover', 'pointerout', 'focusin', 'focusout'] as const) {
  inn.addEventListener(type, (e) => {
    if (box.isOpen() && type.endsWith('r')) return;
    const id = (e.target as Element).closest<HTMLElement>('.c')?.dataset.id;
    // Focus that a mouse has left behind lights nothing
    const lights = type === 'pointerover' || (type === 'focusin' && document.documentElement.classList.contains('by-key'));
    if (id) live.get(`l${id}`)?.classList.toggle('hot', lights);
  });
}

function drawMap() {
  const n = Math.ceil(DAYS / 14);
  const bars = Array<number>(n).fill(0);
  for (const [s, days] of all_) if (!picked.size || picked.has(s)) for (const [d, v] of days) bars[Math.floor((d - START) / 14)]! += counts(s, v);
  const max = barTop(bars);
  let h = bars.map((v, i) => `<i style="left:${(i / n) * 100}%;width:max(1px,calc(${100 / n}% - 1px));height:${Math.min(1, v / max) * 34}px"></i>`).join('');
  for (let y = parts(START).y + 1; y <= parts(TODAY).y; y++) h += `<span style="left:${((Date.UTC(y, 0, 1) / DAY - START) / DAYS) * 100}%">${y}</span>`;
  map.innerHTML = `${h}<u></u><b><em class="x-goes"></em></b>`;
  frame();
}
function frame() {
  const u = map.querySelector('u');
  if (!u) return;
  u.style.left = `${(tape.scrollLeft / W) * 100}%`;
  u.style.width = `${(wide / W) * 100}%`;
}

let due = 0;
tape.addEventListener('scroll', () => { due ||= requestAnimationFrame(() => { due = 0; paint(); }); }, { passive: true });
// The wheel of a mouse goes along the tape. Two fingers on a pad go in every direction. The two look
// alike, so it takes a slanted move, which no wheel can make, to know a pad; after that, also the soft start of one.
let pad = false;
let known = false;
let rest = 0;
// Let go in motion, it goes on for a while. macOS and Windows do that for a pad by sending on what the fingers
// did; on Linux nothing comes after they leave, so there it is done here.
const alone = navigator.platform.startsWith('Linux');
const hand = pace();
const calmed = () => tape.classList.remove('live');
let caught = 0; // when a press stopped it in full motion: that press opens nothing
function toss(time: number, v = hand.now()) {
  hand.clear();
  if (!v || box.isOpen()) return false;
  const [s, end] = [tape.scrollLeft, tape.scrollWidth - tape.clientWidth];
  let went = 0;
  // A hand that goes along does not mean the little it goes up or down
  if (Math.abs(v.y) < Math.abs(v.x) / 4) v.y = 0;
  const go = fling(v, time, (x, y) => {
    const to = clamp(s + x, 0, end);
    tape.scrollLeft = to;
    const was = lift;
    if (v.y) hold(lift - (y - went));
    went = y;
    return (to === s + x && v.x !== 0) || lift !== was;
  }, (left) => { rest = window.setTimeout(calmed, 160); if (left > 0.15) caught = performance.now(); });
  if (go) { clearTimeout(rest); tape.classList.add('live'); }
  return go;
}
tape.addEventListener('wheel', (e) => {
  if (e.ctrlKey) return; // a pinch
  still();
  if (!tape.classList.contains('live')) pad = known && e.deltaMode === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) <= 3;
  if (e.deltaX && e.deltaY && !e.shiftKey) pad = known = true;
  const unit = e.deltaMode === 1 ? 30 : 1;
  if (alone && !e.shiftKey && !e.deltaMode && (pad || !e.deltaY)) hand.add(e.timeStamp, e.deltaX, e.deltaY); else hand.clear();
  tape.scrollLeft += (pad || !e.deltaY ? e.deltaX : e.deltaY) * unit;
  if (pad && e.deltaY) hold(lift - e.deltaY);
  tape.classList.add('live');
  clearTimeout(rest);
  const v = hand.now();
  rest = window.setTimeout(v ? () => { if (!toss(250)) rest = window.setTimeout(calmed, 130); } : calmed, v ? Math.max(24, v.gap * 2) : 160);
  e.preventDefault();
}, { passive: false });
// Holding on moves the tape sideways, and up or down where cards are out of sight.
// With a finger the browser does the first by itself.
let down: { x: number; y: number; s: number; lift: number; mouse: boolean; px: number; py: number } | null = null;
let moved = false;
tape.addEventListener('pointerdown', (e) => {
  moved = e.timeStamp - caught < 60 && caught > 0;
  hand.clear();
  if (e.isPrimary && !e.button) down = { x: e.clientX, y: e.clientY, s: tape.scrollLeft, lift, mouse: e.pointerType === 'mouse', px: e.clientX, py: e.clientY };
});
addEventListener('pointermove', (e) => {
  if (!down) return;
  const dx = e.clientX - down.x;
  const dy = e.clientY - down.y;
  if (!moved && Math.max(down.mouse ? Math.abs(dx) : 0, Math.abs(dy)) > (down.mouse ? 4 : 8)) { moved = true; tape.classList.add('drag'); }
  if (!moved) return;
  if (down.mouse) {
    hand.add(e.timeStamp, down.px - e.clientX, down.py - e.clientY);
    [down.px, down.py] = [e.clientX, e.clientY];
    tape.scrollLeft = down.s - dx;
  }
  hold(down.lift + dy);
});
addEventListener('pointerup', (e) => {
  const v = down?.mouse && moved ? hand.now(2) : null;
  // A hand that came to rest before it let go puts the tape down
  if (v && e.timeStamp - v.t < 50) toss(325, v);
});
const letGo = () => { down = null; tape.classList.remove('drag'); };
for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, letGo);
tape.addEventListener('keydown', (e) => {
  const s = { ArrowUp: 1, ArrowDown: -1 }[e.key];
  if (!s) return;
  e.preventDefault();
  hold(lift + s * LANE);
});

// Music is on almost every day, so stepping passes it unless it was asked for
const steps = (x: Row) => (picked.size ? isPicked(x) : x.source !== 'music');
/** The next row in a direction: its id, or the month that has to be asked for first. */
function next(here: Row, s: 1 | -1): { x?: Row; month?: string } | null {
  const months = list();
  let i = months.findIndex((b) => b.key === here.day.slice(0, 7));
  for (let first = true; i >= 0 && i < months.length; i += s, first = false) {
    const rows = have(months[i]!.key);
    if (!rows) return { month: months[i]!.key };
    const k = rows.filter((x) => steps(x) || (first && x.id === here.id));
    const x = first ? k[k.findIndex((o) => o.id === here.id) + s] : s > 0 ? k[0] : k.at(-1);
    if (x) return { x };
  }
  return null;
}
const box = peek(tape, deck, axisLine, {
  x: (x) => (x.source === 'music' ? dayX(toNum(x.day)) + px / 2 : X(x)),
  card(id) {
    const p = cards.find((c) => c.x.id === id);
    return p && { l: p.c, r: p.c + width, t: topOf(p) + lift, b: topOf(p) + lift + CARD };
  },
  lift: () => lift,
  move: hold,
  next: (x, s) => !!next(x, s),
  async fetch(x, s) {
    let to = next(x, s);
    try {
      while (to?.month) { await load(to.month); to = next(x, s); }
    } catch { return; }
    // Rows that have just come are given their places first
    await arrived;
    return to?.x;
  },
  canZoom: () => scales.indexOf(px) > 0,
  zoom(xs) {
    const middle = (X(xs[0]!) + X(xs.at(-1)!)) / 2;
    scale(scales[scales.indexOf(px) - 1]!, (middle - PAD) / px);
    // What was in the number is shown a moment, among the rest
    lit = new Set(xs.map((x) => x.id));
    tape.classList.add('peeking');
    light();
    setTimeout(() => { if (!box.isOpen()) { tape.classList.remove('peeking'); lit = new Set(); light(); } }, 1800);
  },
  light(ids) { lit = ids; light(); },
});

inn.addEventListener('click', async (e) => {
  if (moved) return;
  // Beside what is open, a press does one thing: it closes it
  if (box.isOpen()) return box.close();
  const on = (e.target as Element).closest<HTMLElement>('[data-k],[data-id],[data-m]');
  const xs = on?.dataset.k ? markOf.get(on.dataset.k)! : [];
  if (xs.length > 1) return box.openAll(xs);
  const id = on?.dataset.id ?? musicAt(e, on?.dataset.m);
  if (!id) return;
  if (!rowOf(id)) { try { await load(id.slice(6, 13)); } catch { return; } } // a day of music whose month is still on its way
  const x = rowOf(id);
  if (x) box.open(x);
});
/** The day of music under a press on the line: its bar, or the nearest one where bars are thin. */
function musicAt(e: MouseEvent, bar?: string): string | undefined {
  if (bar) return `music:${toDay(Number(bar))}`;
  if (picked.size && !picked.has('music')) return;
  if (Math.abs(e.clientY - axisLine.getBoundingClientRect().top) > 12) return;
  const l = e.clientX + tape.scrollLeft - PAD;
  const d = START + Math.floor(l / px);
  const near = Math.floor(5 / px);
  for (let i = 0; i <= near; i++) for (const o of [d - i, d + i]) if (all_.get('music')?.get(o)) return `music:${toDay(o)}`;
}

/** How far the tape is scrolled when a place on the map is in the middle, or as near to it as the ends allow. */
const under = (e: PointerEvent) => clamp((e.clientX / map.clientWidth) * W - tape.clientWidth / 2, 0, W - tape.clientWidth);
/** Asks for the months that would be in the window. */
function need(left: number) {
  const days = [0, 0.5, 1].map((k) => clamp(START + Math.floor((left + tape.clientWidth * k - PAD) / px), START, TODAY));
  return [...new Set(days.map(monthOf))].filter((k) => !have(k) && list().some((b) => b.key === k)).map((k) => load(k));
}
/** Goes there so that it can be seen which way it is. The line of time itself stays. */
function leapTo(left: number) {
  const off = () => left - tape.scrollLeft;
  const there = () => { tape.scrollLeft = left; paint(); };
  if (Math.abs(off()) < tape.clientWidth * 1.5) return glide(off, (px) => { tape.scrollLeft += px; }, there);
  const asked = need(left);
  void leap({
    el: inn, axis: 'X', way: -Math.sign(off()), jump: there,
    copy() {
      const c = twin(tape, false);
      c.classList.add('x-old');
      const all = c.appendChild(twin(inn));
      // Much is drawn ahead on both sides, which the copy does not need
      const l = tape.scrollLeft;
      for (const e of all.querySelectorAll<HTMLElement>('[data-key][style]')) {
        const x = parseFloat(e.style.left);
        if (x > l + wide || x < l - width - 20) e.remove();
      }
      tape.after(c);
      c.scrollLeft = l;
      return c;
    },
    wait: asked.length ? Promise.all(asked).then(() => arrived) : undefined,
  });
}
let pressed: number | null = null; // where on the map, until the hand moves on
const over = [$('zoom'), $('down')];
let waits = 0; // a hand that rests may press: what is there is asked for before
/** Frames the part of time that a press goes to. */
function aim(e: PointerEvent | null) {
  const b = map.querySelector('b');
  if (!b) return;
  b.classList.toggle('on', !!e);
  if (!e) { clearTimeout(waits); return over.forEach((o) => o.classList.remove('room')); }
  const left = under(e);
  b.style.left = `${(left / W) * 100}%`;
  b.style.width = `${(tape.clientWidth / W) * 100}%`;
  const name = b.firstElementChild as HTMLElement;
  name.textContent = dayName(dayAt(left));
  // At the ends the name stays on the page
  const middle = ((left + tape.clientWidth / 2) / W) * map.clientWidth;
  const half = name.offsetWidth / 2;
  name.style.left = `${clamp(middle, half + 8, map.clientWidth - half - 8) - half - b.offsetLeft - 1}px`;
  // What is over the map makes room for the name
  const r = name.getBoundingClientRect();
  for (const o of over) {
    const q = o.getBoundingClientRect();
    o.classList.toggle('room', q.width > 0 && r.left < q.right + 6 && r.right > q.left - 6);
  }
  clearTimeout(waits);
  waits = window.setTimeout(() => need(left).forEach((p) => p.catch(() => {})), 90);
}
map.onpointerdown = (e) => {
  if (box.isOpen()) return box.close();
  map.setPointerCapture(e.pointerId); aim(e);
  pressed = e.clientX;
  leapTo(under(e));
  map.querySelector('u')!.style.left = map.querySelector('b')!.style.left;
};
// Only a press that began here moves it, not one that comes by
map.onpointermove = (e) => {
  // A hand that trembles does not drag
  if (map.hasPointerCapture(e.pointerId) && (pressed === null || Math.abs(e.clientX - pressed) >= 4)) { pressed = null; halt(); tape.scrollLeft = under(e); }
  aim(box.isOpen() ? null : e);
};
map.onpointerup = (e) => { if (e.pointerType !== 'mouse') aim(null); };
map.onpointerleave = map.onpointercancel = () => aim(null);
const inputs = [...$('zoom').querySelectorAll<HTMLInputElement>('input')];
const scales = inputs.map((i) => Number(i.value)).sort((a, b) => b - a);
/** Another scale, around a moment, in days from the start. */
function scale(to: number, middle = (tape.scrollLeft + tape.clientWidth / 2 - PAD) / px) {
  box.close(true);
  px = to;
  for (const i of inputs) i.checked = Number(i.value) === to;
  lift = 0;
  layout();
  tape.scrollLeft = middle * px + PAD - tape.clientWidth / 2;
  from = -1;
  paint();
}
$('zoom').addEventListener('change', (e) => scale(Number((e.target as HTMLInputElement).value)));
const dayAt = (left: number) => (left >= W - tape.clientWidth - 8 ? TODAY : clamp(START + Math.floor((left + tape.clientWidth / 2 - PAD) / px), START, TODAY));
const day = () => dayAt(tape.scrollLeft);
const leftOf = (d: number) => clamp(d >= TODAY ? W : dayX(d) + px / 2 - tape.clientWidth / 2, 0, W - tape.clientWidth);
let opening = true;
shell({
  keeps: true,
  draw() {
    box.close(true);
    lift = 0;
    layout();
    drawMap();
    if (opening) { opening = false; this.go(TODAY); }
  },
  day,
  grab() {
    const [s, l] = [tape.scrollLeft, lift];
    return (dx, dy) => {
      moved = true;
      tape.scrollLeft = s - dx;
      hold(l + dy);
    };
  },
  go(d) {
    tape.scrollLeft = leftOf(d);
    from = -1;
    paint();
  },
  leap: (d) => { box.close(true); leapTo(leftOf(d)); },
});
addEventListener('resize', () => { halt(); box.close(true); lift = 0; layout(); });
