import { DAY, OFFSET, parts, toDay, two } from '../days.ts';
import type { Row } from '../types.ts';
import { briefLong, chain, covers, full, goLink, more, SRC, when, mark } from '../view/render.ts';
import { barTop, counts } from '../view/calendar.ts';
import { esc } from '../view/text.ts';
import { all as all_, have, isPicked, list, load, loaded, onLoad, picked, rowOf, START, TODAY } from './data.ts';
import { $, clamp, hint, setWhere, shell, toHere } from './shell.ts';

const tape = $('tape');
const inn = $('in');
const map = $('map');
const dlg = $<HTMLDialogElement>('dlg');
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
let width = 210;
let lift = 0; // how far the line is moved from the middle, to see cards further out
let axis = 0;
let W = 0;
let from = -1;
let cur = '';

const dayX = (d: number) => (d - START) * px + PAD;
const X = (x: Row) => ((x.at + OFFSET) / DAY - START) * px + PAD;

/**
 * Gives every row that is here its place, by one rule at every scale. First straight over its moment,
 * in a lane in view; then aside, on a slanted line; then in the lanes further out, which come into view
 * by moving the line. What still has no room is a mark on the line, and marks that touch are one, with a number.
 */
function layout() {
  const room = tape.clientHeight;
  axis = Math.round(room / 2) + 8;
  width = innerWidth < 768 ? 180 : 210;
  W = DAYS * px + width + 80;
  inn.style.width = `${W}px`;
  const near = Math.max(1, Math.floor((axis - TOP - ROOM) / LANE));
  const far = Math.max(near, Math.floor((room - KEEP - TOP - ROOM) / LANE));
  const step = width + 12;
  const lanes = [0, 1].map(() => Array.from({ length: far }, (): number[] => []));
  cards = [];
  const left: Row[] = [];
  const rows = loaded().filter((x) => x.source !== 'music' && isPicked(x)).sort((a, b) => RANK[a.source] - RANK[b.source] || b.at - a.at);
  for (const x of rows) {
    const l = X(x);
    const own = x.source === 'neodb' || x.source === 'arena' ? 1 : 0;
    let best: { s: number; k: number; c: number; cost: number } | undefined;
    if (!x.gone) for (const s of picked.size ? [own, 1 - own] : [own]) {
      for (let k = 0; k < far; k++) {
        // The further out, the further aside: lines keep a slope that can be followed
        const reach = Math.min(2 * step, (ROOM + k * LANE) * 1.6);
        const close = lanes[s]![k]!.filter((o) => Math.abs(o - l) < step + reach);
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
      lanes[best.s]![best.k]!.push(best.c);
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
  paint(true);
}
const topOf = (p: Placed) => (p.below ? axis + ROOM + p.k * LANE : axis - ROOM - CARD - p.k * LANE);

/** How far the line may move here: as far as the cards around need, and no further. */
function range(): [number, number] {
  const a = tape.scrollLeft - width;
  const b = a + tape.clientWidth + 2 * width;
  let low = 0, high = 0;
  for (const p of cards) {
    if (p.c < a || p.c > b) continue;
    if (p.below) low = Math.min(low, tape.clientHeight - FOOT - topOf(p) - CARD);
    else high = Math.max(high, TOP - topOf(p));
  }
  return [low, high];
}
function hold(to = lift) {
  // It stays where it was put: only a hand moves it, further out or back
  const [low, high] = range();
  lift = clamp(to, Math.min(low, lift), Math.max(high, lift));
  const mid = $('mid');
  mid.hidden = Math.abs(lift) < 2;
  mid.style.top = `${Math.round(tape.offsetTop + axis + lift)}px`;
  inn.style.setProperty('--lift', `${Math.round(lift)}px`);
  // Cards that are out of sight, up and down
  const a = tape.scrollLeft;
  const b = a + tape.clientWidth;
  const out = [0, 0];
  for (const p of cards) {
    if (p.c + width < a || p.c > b) continue;
    const middle = topOf(p) + CARD / 2 + lift;
    if (middle < 0) out[0]!++;
    else if (middle > tape.clientHeight) out[1]!++;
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
// Months that arrive together are laid out together
let arrived = 0;
onLoad(() => { cancelAnimationFrame(arrived); arrived = requestAnimationFrame(layout); });

// What is drawn, by name. Moving on only takes away what has left and adds what has come: the rest,
// pictures and all, stays as it is.
inn.innerHTML = '<div id="ticks"></div><div id="deck"><svg aria-hidden="true"></svg><div id="axis"></div></div>';
const [ticks, deck] = [...inn.children] as [HTMLElement, HTMLElement];
const [lines, axisLine] = [...deck.children] as [SVGElement, HTMLElement];
const live = new Map<string, Element>();

/** `all`: places have changed, so nothing that is drawn can stay. */
function paint(all = false) {
  const a = tape.scrollLeft;
  const w = tape.clientWidth;
  hold();
  frame();
  setWhere(day());
  const chunk = Math.floor(a / 400);
  if (chunk === from && !all) return;
  from = chunk;
  want();
  if (all) {
    for (const el of live.values()) el.remove();
    live.clear();
    axisLine.style.top = `${axis}px`;
  }
  const lo = chunk * 400 - 700;
  const hi = lo + w + 1800;
  const seen = (l: number) => l > lo && l < hi;
  const keep = new Set<string>();
  const add = ['', '', '']; // ticks, deck, lines
  const put = (layer: number, key: string, html: () => string) => { keep.add(key); if (!live.has(key)) add[layer] += html(); };
  const music = !picked.size || picked.has('music') ? all_.get('music')! : undefined;
  for (let d = Math.max(START, START + Math.floor((lo - PAD) / px)); d <= TODAY; d++) {
    const l = dayX(d);
    if (l > hi) break;
    const p = parts(d);
    if (p.day === 1 && (px > 5 || !p.m)) put(0, `t${d}`, () => `<div class="t${p.m ? '' : ' y'}" data-key="t${d}" style="left:${l}px"><span>${p.m ? p.mon : p.y}</span></div>`);
    else if (px > 40 && p.wd === 'Mon') put(0, `t${d}`, () => `<div class="t week" data-key="t${d}" style="left:${l}px"><span>${p.mon} ${two(p.day)}</span></div>`);
    const plays = music?.get(d);
    if (!plays) continue;
    const t = 3 + Math.min(20, plays * 0.5);
    put(1, `w${d}`, () => `<i class="w" data-key="w${d}" data-m="${d}" style="left:${l + px * 0.2}px;top:${axis - t}px;height:${t * 2}px;width:${Math.max(1, px * 0.6)}px"></i>`);
    if (picked.size === 1 && px > 5) put(1, `m${d}`, () => `<button class="p" data-key="m${d}" data-id="music:${toDay(d)}" aria-label="Music, ${toDay(d)}" style="left:${l + px / 2}px;top:${axis}px"></button>`);
  }
  for (const c of cards) {
    if (!seen(c.c)) continue;
    const { x, l, below } = c;
    const top = topOf(c);
    const id = esc(x.id);
    put(2, `l${x.id}`, () => {
      const [sx, cx] = [Math.round(l) + 0.5, Math.round(c.c) + 0.5];
      return `<path data-key="l${id}" d="M${sx} ${axis}V${below ? axis + 8 : axis - 8}L${cx} ${below ? top : top + CARD}"/>`;
    });
    put(1, `c${x.id}`, () => {
      const p = parts(Math.floor((x.at + OFFSET) / DAY));
      const pics = covers(x);
      const over = x.pile ? 0 : pics.length - 4;
      return `<button class="c s-${x.source}${x.pile ? ' pile' : ''}" data-key="c${id}" data-id="${id}" aria-label="${SRC[x.source].name}, ${x.day}${x.more ? `, ${x.more + 1} posts` : ''}" style="left:${Math.round(c.c)}px;top:${top}px">${chain(x)}<span class="tx"><small>${mark(x.source)}${pics.length ? '' : `${SRC[x.source].name} `}${p.mon} ${two(p.day)}${more(x)}</small><span class="b">${briefLong(x)}</span></span>${pics.length ? `<span class="pics n${Math.min(pics.length, 4)}">${pics.slice(0, 4).map((s) => `<img src="${esc(s)}" alt="" draggable="false" decoding="async">`).join('')}${over > 0 ? `<b>+${over}</b>` : ''}</span>` : ''}</button>`;
    });
  }
  for (const [k, { xs, l }] of marks.entries()) {
    if (!seen(l)) continue;
    const x = xs[0]!;
    put(1, `p${k}`, () => xs.length > 1
      ? `<button class="p many" data-key="p${k}" data-k="${k}" data-id="${esc(x.id)}" aria-label="${xs.length} more, from ${x.day} back" style="left:${l}px;top:${axis}px">${xs.length}</button>`
      : `<button class="p${x.gone ? ' gone' : ''}" data-key="p${k}" data-k="${k}" data-id="${esc(x.id)}" aria-label="${SRC[x.source].name}, ${x.day}" style="left:${l}px;top:${axis}px"></button>`);
  }
  for (const [key, el] of live) if (!keep.has(key)) { el.remove(); live.delete(key); }
  [ticks, deck, lines].forEach((box, i) => {
    if (!add[i]) return;
    const last = box.lastElementChild;
    box.insertAdjacentHTML('beforeend', add[i]!);
    for (let el = last ? last.nextElementSibling : box.firstElementChild; el; el = el.nextElementSibling) live.set((el as HTMLElement).dataset.key!, el);
  });
}
// What a mark or a bar stands for, before it is opened
inn.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse' || down) return;
  const on = (e.target as Element).closest<HTMLElement>('.p,.w');
  if (!on) return hint(null);
  const { k, m } = on.dataset;
  if (k) {
    const { xs } = marks[Number(k)]!;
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
    const id = (e.target as Element).closest<HTMLElement>('.c')?.dataset.id;
    if (id) live.get(`l${id}`)?.classList.toggle('hot', type === 'pointerover' || type === 'focusin');
  });
}

function drawMap() {
  const n = Math.ceil(DAYS / 14);
  const bars = Array<number>(n).fill(0);
  for (const [s, days] of all_) if (!picked.size || picked.has(s)) for (const [d, v] of days) bars[Math.floor((d - START) / 14)]! += counts(s, v);
  const max = barTop(bars);
  let h = bars.map((v, i) => `<i style="left:${(i / n) * 100}%;width:max(1px,calc(${100 / n}% - 1px));height:${Math.min(1, v / max) * 34}px"></i>`).join('');
  for (let y = parts(START).y + 1; y <= parts(TODAY).y; y++) h += `<span style="left:${((Date.UTC(y, 0, 1) / DAY - START) / DAYS) * 100}%">${y}</span>`;
  map.innerHTML = `${h}<u></u>`;
  frame();
}
function frame() {
  const u = map.querySelector('u');
  if (!u) return;
  u.style.left = `${(tape.scrollLeft / W) * 100}%`;
  u.style.width = `${(tape.clientWidth / W) * 100}%`;
}

let due = 0;
tape.addEventListener('scroll', () => { due ||= requestAnimationFrame(() => { due = 0; paint(); }); }, { passive: true });
// The wheel of a mouse goes along the tape. Two fingers on a pad go in every direction. The two look
// alike, so it takes a slanted move, which no wheel can make, to know a pad; after that, also the soft start of one.
let pad = false;
let known = false;
let rest = 0;
tape.addEventListener('wheel', (e) => {
  if (e.ctrlKey) return; // a pinch
  if (!tape.classList.contains('live')) pad = known && e.deltaMode === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) <= 3;
  if (e.deltaX && e.deltaY && !e.shiftKey) pad = known = true;
  const unit = e.deltaMode === 1 ? 30 : 1;
  tape.scrollLeft += (pad || !e.deltaY ? e.deltaX : e.deltaY) * unit;
  if (pad && e.deltaY) hold(lift - e.deltaY);
  tape.classList.add('live');
  clearTimeout(rest);
  rest = setTimeout(() => tape.classList.remove('live'), 160);
  e.preventDefault();
}, { passive: false });
// Holding on moves the tape sideways, and up or down where cards are out of sight.
// With a finger the browser does the first by itself.
let down: { x: number; y: number; s: number; lift: number; mouse: boolean } | null = null;
let moved = false;
tape.addEventListener('pointerdown', (e) => {
  moved = false;
  if (e.isPrimary && !e.button) down = { x: e.clientX, y: e.clientY, s: tape.scrollLeft, lift, mouse: e.pointerType === 'mouse' };
});
addEventListener('pointermove', (e) => {
  if (!down) return;
  const dx = e.clientX - down.x;
  const dy = e.clientY - down.y;
  if (!moved && Math.max(down.mouse ? Math.abs(dx) : 0, Math.abs(dy)) > (down.mouse ? 4 : 8)) { moved = true; tape.classList.add('drag'); }
  if (!moved) return;
  if (down.mouse) tape.scrollLeft = down.s - dx;
  hold(down.lift + dy);
});
const letGo = () => { down = null; tape.classList.remove('drag'); };
for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, letGo);
tape.addEventListener('keydown', (e) => {
  const s = { ArrowUp: 1, ArrowDown: -1 }[e.key];
  if (!s) return;
  e.preventDefault();
  hold(lift + s * LANE);
});

inn.addEventListener('click', async (e) => {
  const id = (e.target as Element).closest<HTMLElement>('[data-id]')?.dataset.id;
  if (!id || moved) return;
  if (!rowOf(id)) await load(id.slice(6, 13)); // a day of music whose month is still on its way
  show(id);
});
function show(id: string) {
  const x = rowOf(id);
  if (!x) return;
  cur = id;
  $('dt').innerHTML = `${mark(x.source)}${SRC[x.source].name}, ${when(x)}`;
  $('db').dataset.row = id;
  $('db').innerHTML = full(x);
  $('way').innerHTML = goLink(x, 'x-bar');
  $<HTMLButtonElement>('older').disabled = !next(1);
  $<HTMLButtonElement>('newer').disabled = !next(-1);
  if (!dlg.open) dlg.showModal();
  toHere($('db'));
}

// Music is on almost every day, so stepping passes it unless it was asked for
const steps = (x: Row) => (picked.size ? isPicked(x) : x.source !== 'music');
/** The next row in a direction: its id, or the month that has to be asked for first. */
function next(s: 1 | -1): { id?: string; month?: string } | null {
  const here = rowOf(cur)!;
  const months = list();
  let i = months.findIndex((b) => b.key === here.day.slice(0, 7));
  for (let first = true; i >= 0 && i < months.length; i += s, first = false) {
    const rows = have(months[i]!.key);
    if (!rows) return { month: months[i]!.key };
    const fit = rows.filter(steps);
    const k = first ? rows.filter((x) => steps(x) || x.id === cur) : fit;
    const to = first ? k[k.findIndex((x) => x.id === cur) + s] : s > 0 ? fit[0] : fit.at(-1);
    if (to) return { id: to.id };
  }
  return null;
}
async function step(s: 1 | -1) {
  let to = next(s);
  try {
    while (to?.month) { await load(to.month); to = next(s); }
  } catch { return; }
  if (!to?.id) return;
  show(to.id);
  tape.scrollLeft = X(rowOf(to.id)!) - tape.clientWidth / 2;
}
$('older').onclick = () => step(1);
$('newer').onclick = () => step(-1);

const seek = (e: PointerEvent) => {
  const r = map.getBoundingClientRect();
  tape.scrollLeft = ((e.clientX - r.left) / r.width) * W - tape.clientWidth / 2;
};
map.onpointerdown = (e) => { map.setPointerCapture(e.pointerId); seek(e); };
map.onpointermove = (e) => { if (e.buttons) seek(e); };
$('zoom').addEventListener('change', (e) => {
  const middle = (tape.scrollLeft + tape.clientWidth / 2 - PAD) / px;
  px = Number((e.target as HTMLInputElement).value);
  lift = 0;
  layout();
  tape.scrollLeft = middle * px + PAD - tape.clientWidth / 2;
  from = -1;
  paint();
});
const atEnd = () => tape.scrollLeft >= W - tape.clientWidth - 8;
const day = () => (atEnd() ? TODAY : clamp(START + Math.floor((tape.scrollLeft + tape.clientWidth / 2 - PAD) / px), START, TODAY));
let opening = true;
shell({
  draw() {
    lift = 0;
    layout();
    drawMap();
    if (opening) { opening = false; this.go(TODAY); }
  },
  day,
  go(d) {
    tape.scrollLeft = d >= TODAY ? W : dayX(d) + px / 2 - tape.clientWidth / 2;
    from = -1;
    paint();
  },
});
addEventListener('resize', () => { lift = 0; layout(); });
