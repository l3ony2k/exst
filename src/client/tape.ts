import { DAY, OFFSET, parts, toDay } from '../days.ts';
import type { Row } from '../types.ts';
import { brief, cover, full, goLink, more, SRC, when } from '../view/render.ts';
import { barTop, counts } from '../view/calendar.ts';
import { esc } from '../view/text.ts';
import { all, have, isPicked, list, load, loaded, picked, rowOf, START, TODAY } from './data.ts';
import { $, clamp, setWhere, shell } from './shell.ts';

const tape = $('tape');
const inn = $('in');
const map = $('map');
const dlg = $<HTMLDialogElement>('dlg');
const CARD = 88, ROOM = 27, PAD = 40;
const DAYS = TODAY - START + 1;
const RANK = { blog: 0, status: 1, arena: 2, neodb: 3, fediverse: 4, bluesky: 4, music: 9 };
let px = 48; // one day
let cards: { x: Row; l: number; below: boolean; k: number }[] = [];
let dots: { x: Row; l: number }[] = [];
let axis = 0;
let W = 0;
let from = -1;
let cur = '';

const dayX = (d: number) => (d - START) * px + PAD;
const X = (x: Row) => ((x.at + OFFSET) / DAY - START) * px + PAD;

/** Gives every row that is here its place: a card if there is room, else a dot on the line. */
function layout() {
  axis = Math.round(tape.clientHeight / 2) + 8;
  const width = innerWidth < 768 ? 180 : 210;
  W = DAYS * px + width + 80;
  inn.style.width = `${W}px`;
  const n = Math.max(1, Math.floor((axis - 32 - ROOM) / (CARD + 14)));
  const lanes = [0, 1].map(() => Array.from({ length: n }, (): number[] => []));
  cards = [];
  dots = [];
  const rows = loaded().filter((x) => x.source !== 'music' && isPicked(x)).sort((a, b) => RANK[a.source] - RANK[b.source] || b.at - a.at);
  for (const x of rows) {
    const l = X(x);
    const own = x.source === 'neodb' || x.source === 'arena' ? 1 : 0;
    const free = x.gone ? undefined : (picked.size ? [own, 1 - own] : [own])
      .flatMap((s) => lanes[s]!.map((lane, k) => ({ s, k, lane })))
      .find(({ lane }) => !lane.some((o) => Math.abs(o - l) < width + 12));
    if (free) {
      free.lane.push(l);
      cards.push({ x, l, below: free.s === 1, k: free.k });
    } else dots.push({ x, l });
  }
  from = -1;
  paint();
}

/** Asks for the months in view, once the tape rests a moment. */
let timer = 0;
function want() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const low = Math.floor((tape.scrollLeft - 700 - PAD) / px) + START;
    const high = low + Math.ceil((tape.clientWidth + 1400) / px);
    const keys = list().filter((b) => b.days[0]!.d >= low && b.days.at(-1)!.d <= high && !have(b.key)).map((b) => b.key);
    if (!keys.length) return;
    const got = await Promise.allSettled(keys.map(load));
    if (got.some((g) => g.status === 'fulfilled')) layout();
  }, 90);
}

function paint() {
  const a = tape.scrollLeft;
  const w = tape.clientWidth;
  const chunk = Math.floor(a / 400);
  frame();
  setWhere(day());
  if (chunk === from) return;
  from = chunk;
  want();
  const lo = chunk * 400 - 700;
  const hi = lo + w + 1800;
  const seen = (l: number) => l > lo && l < hi;
  let h = `<div id="axis" style="top:${axis}px"></div>`;
  const music = !picked.size || picked.has('music') ? all.get('music')! : undefined;
  for (let d = Math.max(START, START + Math.floor((lo - PAD) / px)); d <= TODAY; d++) {
    const l = dayX(d);
    if (l > hi) break;
    const p = parts(d);
    if (p.day === 1 && (px > 5 || !p.m)) h += `<div class="t${p.m ? '' : ' y'}" style="left:${l}px">${p.m ? p.mon : p.y}</div>`;
    else if (px > 40 && p.wd === 'Mon') h += `<div class="t week" style="left:${l}px">${p.mon} ${p.day}</div>`;
    const plays = music?.get(d);
    if (plays) {
      const t = 3 + Math.min(20, plays * 0.5);
      h += `<i class="w" style="left:${l + px * 0.2}px;top:${axis - t}px;height:${t * 2}px;width:${Math.max(1, px * 0.6)}px"></i>`;
      if (picked.size === 1 && px > 5) h += `<button class="p" data-id="music:${toDay(d)}" aria-label="Music, ${toDay(d)}" style="left:${l + px / 2}px;top:${axis}px"></button>`;
    }
  }
  for (const { x, l, below, k } of cards) {
    if (!seen(l)) continue;
    const top = below ? axis + ROOM + k * (CARD + 14) : axis - ROOM - CARD - k * (CARD + 14);
    const pic = cover(x);
    const p = parts(Math.floor((x.at + OFFSET) / DAY));
    h += `<i class="stem" style="left:${l}px;top:${below ? axis : top}px;height:${below ? top - axis : axis - top}px"></i><button class="c s-${x.source}" data-id="${esc(x.id)}" style="left:${l}px;top:${top}px"><span><small>${SRC[x.source].name} ${p.mon} ${p.day}${more(x)}</small><span class="b">${brief(x)}</span></span>${pic ? `<img src="${esc(pic)}" alt="" draggable="false" decoding="async">` : ''}</button>`;
  }
  for (const { x, l } of dots) if (seen(l)) h += `<button class="p${x.gone ? ' gone' : ''}" data-id="${esc(x.id)}" aria-label="${SRC[x.source].name}, ${x.day}" style="left:${l}px;top:${axis}px"></button>`;
  inn.innerHTML = h;
}

function drawMap() {
  const n = Math.ceil(DAYS / 14);
  const bars = Array<number>(n).fill(0);
  for (const [s, days] of all) if (!picked.size || picked.has(s)) for (const [d, v] of days) bars[Math.floor((d - START) / 14)]! += counts(s, v);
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

tape.addEventListener('scroll', () => requestAnimationFrame(paint), { passive: true });
tape.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  tape.scrollLeft += e.deltaY;
  e.preventDefault();
}, { passive: false });
let down: { x: number; s: number } | null = null;
let moved = false;
tape.addEventListener('pointerdown', (e) => {
  moved = false;
  if (e.pointerType === 'mouse' && !e.button) down = { x: e.clientX, s: tape.scrollLeft };
});
addEventListener('pointermove', (e) => {
  if (!down) return;
  const dx = e.clientX - down.x;
  if (Math.abs(dx) > 4) { moved = true; tape.classList.add('drag'); }
  if (moved) tape.scrollLeft = down.s - dx;
});
addEventListener('pointerup', () => { down = null; tape.classList.remove('drag'); });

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
  $('dt').textContent = `${SRC[x.source].name}, ${when(x)}`;
  $('db').dataset.row = id;
  $('db').innerHTML = full(x);
  $('db').scrollTop = 0;
  $('way').innerHTML = goLink(x, 'x-bar');
  $<HTMLButtonElement>('older').disabled = !next(1);
  $<HTMLButtonElement>('newer').disabled = !next(-1);
  if (!dlg.open) dlg.showModal();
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
addEventListener('resize', layout);
