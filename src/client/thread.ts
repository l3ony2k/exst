import { toDay } from '../days.ts';
import type { Row } from '../types.ts';
import { barTop, type Block } from '../view/calendar.ts';
import { CROSS, full, goLink, SRC, when } from '../view/render.ts';
import { mark as badge } from '../view/icons.ts';
import { esc } from '../view/text.ts';
import { blockHtml, lineHtml, yearsOf } from '../view/thread.ts';
import { have, isPicked, list, load, picked, rowOf, TODAY } from './data.ts';
import { $, calm, clamp, setWhere, shell, toHere } from './shell.ts';

const line = $('line');
const rail = $('rail');
let months: Block[] = [];
let boxes: HTMLElement[] = [];
let years = new Map<number, number>();
let served = line.childElementCount > 0;

function draw() {
  months = list();
  years = yearsOf(months);
  // The first months came drawn with the page
  if (!served || picked.size) line.innerHTML = lineHtml(months, () => null);
  const oldest = months.at(-1)?.days.at(-1)!.d;
  line.insertAdjacentHTML('beforeend', `<p class="end">${oldest === undefined ? 'Nothing here yet.' : `${toDay(oldest)}, the first ${picked.size ? 'of these' : 'trace'}. Before this there is nothing to show.`}</p>`);
  served = false;
  boxes = [...line.querySelectorAll<HTMLElement>('.month')];
  near.disconnect();
  boxes.forEach((b) => near.observe(b));
  drawRail();
  place();
  reopen();
}

// Months are drawn when they come near: first the days, then, when they arrive, the rows
const near = new IntersectionObserver((seen) => {
  for (const s of seen) if (s.isIntersecting) { near.unobserve(s.target); void fill(s.target as HTMLElement); }
}, { rootMargin: '1800px 0px' });
async function fill(box: HTMLElement) {
  if ('full' in box.dataset) return;
  const i = boxes.indexOf(box);
  const b = months[i]!;
  const newer = i ? months[i - 1]!.days.at(-1)!.d : undefined;
  const put = (rows: Row[] | null) => keepPlace(box, () => { box.innerHTML = blockHtml(b, newer, years, rows); });
  if (!have(b.key)) put(null);
  try {
    const rows = (await load(b.key)).filter(isPicked);
    if (!box.isConnected) return;
    put(rows);
    box.dataset.full = '';
    revive(box);
  } catch {
    if (box.isConnected) setTimeout(() => near.observe(box), 5000);
  }
}
// Safari does not hold the page still when something above it changes its height
const ANCHORS = CSS.supports('overflow-anchor', 'auto');
function keepPlace(box: HTMLElement, change: () => void) {
  const before = box.getBoundingClientRect();
  change();
  if (!ANCHORS && before.bottom < 0) scrollBy(0, box.getBoundingClientRect().height - before.height);
}

function drawRail() {
  const max = barTop(months.map((m) => m.n));
  let y = 0;
  let last = -9;
  rail.style.setProperty('--n', String(months.length));
  rail.innerHTML = months.map((m, i) => {
    const top = (i / months.length) * 100;
    // Years with few months would write over each other
    const label = m.y !== y && top - last > 2.4;
    y = m.y;
    if (label) last = top;
    return `<i style="top:${top}%;width:${4 + 18 * Math.min(1, m.n / max)}px"></i>${label ? `<span style="top:min(${top}%,100% - 13px)">${m.y}</span>` : ''}`;
  }).join('') + '<u></u><em></em>';
}

// Open rows: id -> card beside the thread (wide) or null (opened in place)
interface Card { el: HTMLElement; path: SVGPathElement; y: number | null; to: number; from: number; rx: number; ry: number; h: number; w: number; x: number }
const wrap = document.querySelector<HTMLElement>('.wrap')!;
const side = $('side');
const svg = side.firstElementChild!;
const open = new Map<string, Card | null>();
const WIDE = matchMedia('(min-width:1300px)');
const recOf = (id: string) => line.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
const rowBtn = (rec: Element) => rec.firstElementChild as HTMLElement;
const inside = (rec: Element) => rec.querySelector<HTMLElement>('.body>div')!;

line.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('.row');
  if (!b) return;
  const id = b.parentElement!.dataset.id!;
  const url = rowOf(id)?.url;
  if ((e.metaKey || e.ctrlKey) && url) window.open(url, '_blank', 'noopener');
  else toggle(id);
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && WIDE.matches && open.size && (e.target as Element).id !== 'closeall' && !document.querySelector('dialog[open],:popover-open')) toggle([...open.keys()].at(-1)!);
});
function toggle(id: string) {
  if (open.has(id)) drop(id, true);
  else { open.set(id, null); show(id); }
  settle(true);
  sync();
}
function closeAll() {
  [...open.keys()].forEach((id) => drop(id, true));
  sync();
}
// With cards open, thread and cards are centred together; without, the thread alone is
const EDGE = 56, LEAD = 72, TEXT = 708; // rail, leader line, thread up to the end of its rows
const width = () => document.documentElement.clientWidth;
const cardWidth = () => Math.min(460, width() - EDGE - TEXT - LEAD - 36);
function sync() {
  const on = WIDE.matches && open.size > 0;
  wrap.style.translate = on ? Math.round(Math.max(16, (width() - EDGE - TEXT - LEAD - cardWidth()) / 2) - (width() - wrap.offsetWidth) / 2) + 'px' : '';
  $('closeall').hidden = !open.size;
  $('closeall').dataset.confirm = `Close ${open.size}?`;
}
function drop(id: string, fade: boolean) {
  const c = open.get(id);
  if (c) {
    sized.unobserve(c.el);
    const end = () => { c.el.remove(); c.path.remove(); };
    if (fade) {
      c.el.classList.add('out');
      c.path.classList.add('out');
      c.el.inert = true;
      setTimeout(end, 140);
    } else end();
  }
  open.delete(id);
  const r = recOf(id);
  if (r) mark(r, false);
}
function mark(rec: HTMLElement, on: boolean) {
  rec.classList.toggle('open', on);
  rec.classList.remove('hot');
  rowBtn(rec).setAttribute('aria-expanded', String(on));
  inside(rec).inert = !on || WIDE.matches;
}
function show(id: string) {
  const rec = recOf(id);
  const x = rowOf(id);
  if (!rec || !x) return;
  if (WIDE.matches) {
    const name = SRC[x.source].name;
    side.insertAdjacentHTML('beforeend', `<article class="lok-card side" data-row="${esc(id)}" aria-label="${name}, ${when(x)}"><h3 class="lok-window-title"><span class="lok-cut">${badge(x.source)}${name}<small>${when(x)}</small></span><button class="lok-btn lok-btn-icon" type="button" aria-label="Close">${CROSS}</button></h3><div class="in">${full(x)}</div>${goLink(x, 'x-bar')}</article>`);
    const el = side.lastElementChild as HTMLElement;
    const path = svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    el.querySelector('button')!.onclick = () => {
      toggle(id);
      const r = recOf(id);
      if (r) rowBtn(r).focus({ preventScroll: true });
    };
    const hot = (on: boolean) => [el, path, recOf(id)].forEach((n) => n?.classList.toggle('hot', on));
    el.onpointerenter = () => hot(true);
    el.onpointerleave = () => hot(false);
    rowBtn(rec).onpointerenter = () => { if (open.get(id)) hot(true); };
    rowBtn(rec).onpointerleave = () => { if (open.get(id)) hot(false); };
    open.set(id, { el, path, y: null, to: 0, from: 0, rx: 0, ry: 0, h: 0, w: 0, x: 0 });
    sized.observe(el);
    toHere(el.querySelector('.in')!);
  } else {
    const box = inside(rec);
    box.innerHTML = `<div class="lok-card in-place" data-row="${esc(id)}"><div>${full(x)}</div>${goLink(x, 'x-bar')}</div>`;
    void box.offsetHeight; // so that it opens from nothing
  }
  mark(rec, true);
}
// Each card wants to sit a little above its row. Cards that would overlap form a group,
// and the group moves as one to where its members are closest to their own rows.
let raf = 0;
function settle(move: boolean) {
  if (!WIDE.matches || !open.size) return;
  const o = side.getBoundingClientRect();
  const cards: Card[] = [];
  for (const [id, c] of open) {
    const rec = recOf(id);
    if (!c || !rec) continue;
    const r = rowBtn(rec).getBoundingClientRect();
    c.rx = r.right - o.left;
    c.ry = r.top + r.height / 2 - o.top;
    c.h = c.el.offsetHeight;
    cards.push(c);
  }
  if (!cards.length) return;
  cards.sort((a, b) => a.ry - b.ry);
  const left = cards[0]!.rx + LEAD;
  const w = cardWidth();
  const GAP = 16;
  const groups: { cs: Card[]; sum: number; h: number; top: number }[] = [];
  for (const c of cards) {
    c.x = left;
    c.el.style.left = `${left}px`;
    if (c.w !== w) { c.el.style.width = `${(c.w = w)}px`; c.h = c.el.offsetHeight; }
    const sum = c.ry - Math.min(110, c.h * 0.4);
    let g = { cs: [c], sum, h: c.h + GAP, top: Math.max(20, sum) };
    for (let p = groups.at(-1); p && p.top + p.h > g.top; p = groups.at(-1)) {
      groups.pop();
      g = { cs: p.cs.concat(g.cs), sum: p.sum + g.sum - p.h * g.cs.length, h: p.h + g.h, top: 0 };
      g.top = Math.max(20, g.sum / g.cs.length);
    }
    groups.push(g);
  }
  for (const g of groups) {
    let y = g.top;
    for (const c of g.cs) { c.to = Math.round(y); y += c.h + GAP; }
  }
  cancelAnimationFrame(raf);
  const t0 = performance.now();
  for (const c of cards) c.from = c.y ?? c.to;
  const step = (t: number) => {
    const k = move && !calm.matches ? clamp((t - t0) / 180, 0, 1) : 1;
    const e = 1 - (1 - k) ** 3;
    for (const c of cards) {
      c.y = c.from + (c.to - c.from) * e;
      c.el.style.transform = `translateY(${c.y}px)`;
      c.path.setAttribute('d', `M${c.rx} ${Math.round(c.ry) + 0.5}h10L${c.x} ${Math.round(c.y) + 0.5}`);
    }
    if (k < 1) raf = requestAnimationFrame(step);
  };
  step(t0);
}
// Pictures load and far months get their real height: keep the lines on their rows
const sized = new ResizeObserver(() => settle(false));
sized.observe(line);
/** Shows what was open again, after its month was drawn anew. */
function revive(box: ParentNode) {
  for (const id of [...open.keys()]) {
    const rec = recOf(id);
    if (!open.get(id) && rec && box.contains(rec) && !rec.classList.contains('open')) show(id);
  }
  settle(false);
}
function reopen() {
  const ids = [...open.keys()].filter((id) => isPicked(rowOf(id)!));
  [...open.keys()].forEach((id) => drop(id, false));
  ids.forEach((id) => open.set(id, null));
  revive(line);
  sync();
}
function mode() {
  document.body.classList.toggle('wide', WIDE.matches);
  document.body.classList.toggle('inline', !WIDE.matches);
}
WIDE.addEventListener('change', () => { mode(); reopen(); });
addEventListener('resize', () => { settle(false); sync(); });
mode();

const LINE = 80; // what is under this height is "here"
const topOf = (e: Element) => e.getBoundingClientRect().top;
function monthHere() {
  // Blocks are in order, so halve the search
  let low = 0, high = boxes.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (topOf(boxes[mid]!) <= LINE) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}
function day(i = monthHere()): number {
  if (scrollY < 150 || i < 0) return TODAY;
  const el = [...boxes[i]!.querySelectorAll<HTMLElement>('.day')].findLast((e) => topOf(e) <= LINE);
  return el ? Number(el.dataset.d) : months[i]!.days[0]!.d;
}
function place() {
  const i = Math.max(0, monthHere());
  setWhere(day(i), scrollY < 150);
  const u = rail.querySelector('u');
  if (!u || !boxes[i]) return;
  const r = boxes[i].getBoundingClientRect();
  u.style.top = `${((i + clamp((LINE - r.top) / r.height, 0, 1)) / months.length) * 100}%`;
}
let waiting = false;
addEventListener('scroll', () => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => { waiting = false; place(); });
}, { passive: true });

// Months on the way change height as they are drawn, so aim until the place holds still
let aim = 0;
function goTo(find: () => Element | undefined) {
  const me = ++aim;
  let still = 0;
  const until = performance.now() + 2500;
  const step = () => {
    const el = me === aim && find();
    if (!el) return;
    const off = topOf(el) - 60;
    if (Math.abs(off) > 1) { scrollBy(0, off); still = 0; } else still += 1;
    if (still < 20 && performance.now() < until) requestAnimationFrame(step);
  };
  step();
}
const goMonth = (i: number) => goTo(() => boxes[i]);
function go(d: number) {
  if (d >= TODAY) { aim++; return scrollTo(0, 0); }
  const i = months.findIndex((m) => m.days.at(-1)!.d <= d);
  if (i < 0) return goTo(() => boxes.at(-1));
  goTo(() => [...boxes[i]!.querySelectorAll<HTMLElement>('.day')].find((e) => Number(e.dataset.d) <= d) ?? boxes[i]);
}
for (const type of ['wheel', 'touchstart', 'keydown']) addEventListener(type, () => aim++, { passive: true });

const at = (e: PointerEvent) => {
  const r = rail.getBoundingClientRect();
  return { r, i: clamp(Math.floor(((e.clientY - r.top) / r.height) * months.length), 0, months.length - 1) };
};
function tip(e: PointerEvent) {
  const { r, i } = at(e);
  const em = rail.querySelector('em');
  if (!em || !months[i]) return;
  em.textContent = `${months[i].mon} ${months[i].y}`;
  em.style.top = `${clamp(e.clientY - r.top, 12, r.height - 12)}px`;
}
rail.onpointerdown = (e) => { rail.setPointerCapture(e.pointerId); rail.classList.add('drag'); tip(e); goMonth(at(e).i); };
rail.onpointerup = rail.onpointercancel = () => rail.classList.remove('drag');
rail.onpointermove = (e) => { tip(e); if (e.buttons) goMonth(at(e).i); };

$('closeall').addEventListener('confirm', closeAll);
shell({ draw, day: () => day(), go });
