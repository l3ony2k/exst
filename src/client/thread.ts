import { toDay } from '../days.ts';
import type { Row } from '../types.ts';
import { barTop, type Block } from '../view/calendar.ts';
import { CROSS, full, goLink, SRC, when, mark as badge } from '../view/render.ts';
import { esc } from '../view/text.ts';
import { blockHtml, lineHtml, yearsOf } from '../view/thread.ts';
import { arrange, before, threadAt, type Hold, type Want } from './beside.ts';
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
  if (!ANCHORS && !holds.length && before.bottom < 0) scrollBy(0, box.getBoundingClientRect().height - before.height);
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
interface Card extends Want { el: HTMLElement; path: SVGPathElement; /** where it is, and is going, from the top of the thread */ now: number | null; to: number; from: number; rx: number; w: number; x: number }
const wrap = document.querySelector<HTMLElement>('.wrap')!;
const side = $('side');
const hold = $('hold');
const stick = $('stick');
const room = $('room');
const svg = stick.lastElementChild!;
const open = new Map<string, Card | null>();
const WIDE = matchMedia('(min-width:1300px)');
const recOf = (id: string) => line.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
const rowBtn = (rec: Element) => rec.firstElementChild as HTMLElement;
const inside = (rec: Element) => rec.querySelector<HTMLElement>('.body>div')!;

line.addEventListener('click', async (e) => {
  const b = (e.target as Element).closest('.row');
  if (!b) return;
  const id = b.parentElement!.dataset.id!;
  // The newest months come drawn with the page, a moment before their rows
  if (!rowOf(id)) await load(b.closest<HTMLElement>('.month')!.dataset.m!).catch(() => {});
  if (!rowOf(id)) return;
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
  settle(true, id);
  sync();
}
function closeAll() {
  [...open.keys()].forEach((id) => drop(id, true));
  settle(true);
  sync();
}
// With cards open, thread and cards are centred together; without, the thread alone is
const EDGE = 56, LEAD = 72, TEXT = 708; // rail, leader line, thread up to the end of its rows
const width = () => document.documentElement.clientWidth;
const cardWidth = () => Math.min(460, width() - EDGE - TEXT - LEAD - 40);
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
    const r = rowBtn(rec).getBoundingClientRect();
    open.set(id, { el, path, now: null, to: 0, from: 0, rx: 0, y: 0, h: 0, w: 0, x: 0, sy: clamp(r.top + r.height / 2, BAR + 34, innerHeight - BAR - 34), n: ++opens });
    sized.observe(el);
    const box = el.querySelector<HTMLElement>('.in')!;
    toHere(box);
    box.addEventListener('scroll', () => fade(box), { passive: true });
  } else {
    const box = inside(rec);
    box.innerHTML = `<div class="lok-card in-place" data-row="${esc(id)}"><div>${full(x)}</div>${goLink(x, 'x-bar')}</div>`;
    void box.offsetHeight; // so that it opens from nothing
  }
  mark(rec, true);
}
// Where the cards go is worked out in beside.ts. A hold is made by the browser itself: the thread is sticky, and
// the empty room after it is how long it stays. So the page scrolls as ever, by any means, and nothing is in its way.
const BAR = 35;
let holds: Hold[] = [];
let opens = 0;
let raf = 0;
const threadTop = () => hold.getBoundingClientRect().top + scrollY;
/** Gives the room to the hold that is on or next. Moving on to another one changes nothing that can be seen. */
function lay(s = scrollY) {
  let i = 0;
  while (i < holds.length - 1 && s > holds[i]!.t + before(holds, i + 1)) i++;
  const h = holds[i];
  const past = before(holds, i);
  hold.style.paddingTop = `${past}px`;
  room.style.height = `${h?.e ?? 0}px`;
  hold.style.paddingBottom = `${h ? before(holds, holds.length) - past - h.e : 0}px`;
  stick.style.top = h ? `${threadTop() - h.t}px` : '';
  stick.classList.toggle('held', !!h);
  // The browser would hold on to things that are meant to pass by
  document.documentElement.style.overflowAnchor = h ? 'none' : '';
}
// What is at the top of the window, to stay there when the thread above it changes its height
let ref: { d: string; y: number } | null = null;
function keepRef(el = dayHere(monthHere())) {
  ref = el ? { d: el.dataset.d!, y: topOf(el) - topOf(stick) } : null;
}
function lines() {
  const s = scrollY;
  const behind = s - threadAt(holds, s).v; // how far the page is ahead of the thread
  for (const c of open.values()) {
    if (c && c.now !== null) c.path.setAttribute('d', `M${c.rx} ${Math.round(c.y) + 0.5}h10L${c.x} ${Math.round(c.now - behind) + 0.5}`);
  }
}
/** Marks the edges a card goes on beyond. */
function fade(box: HTMLElement) {
  box.classList.toggle('up', box.scrollTop > 2);
  box.classList.toggle('down', box.scrollHeight - box.clientHeight - box.scrollTop > 2);
}
/** Puts the cards in their places. The thread stays where it is in the window; a row just opened gets its card beside it. */
function settle(move: boolean, opened?: string) {
  const s = scrollY;
  const old = threadAt(holds, s);
  const total = before(holds, holds.length);
  if (!WIDE.matches || !open.size) {
    if (!holds.length) return;
    holds = [];
    lay();
    scrollTo({ top: old.v, behavior: 'instant' });
    return;
  }
  const o = stick.getBoundingClientRect();
  if (holds.length && ref) {
    const el = line.querySelector(`.day[data-d="${ref.d}"]`);
    if (el) old.v += topOf(el) - o.top - ref.y;
  }
  const cards: Card[] = [];
  const w = cardWidth();
  for (const [id, c] of open) {
    const rec = recOf(id);
    if (!c || !rec) continue;
    const r = rowBtn(rec).getBoundingClientRect();
    c.rx = r.right - o.left;
    c.x = c.rx + LEAD;
    c.y = r.top + r.height / 2 - o.top;
    c.el.style.left = `${c.x}px`;
    if (c.w !== w) c.el.style.width = `${(c.w = w)}px`;
    c.h = c.el.offsetHeight;
    fade(c.el.querySelector<HTMLElement>('.in')!);
    cards.push(c);
  }
  if (!cards.length) return;
  cards.sort((a, b) => a.y - b.y);
  const top = threadTop();
  const max = document.documentElement.scrollHeight - innerHeight - total;
  const plan = arrange(cards, { a: BAR + 16, b: innerHeight - BAR - 16, top, max });
  // The same moment of the thread, in the new plan
  const near = (h: Hold) => Math.abs(h.t - old.v) < 2;
  let to = old.v + plan.holds.reduce((n, h) => n + (h.t < old.v && !near(h) ? h.e : 0), 0);
  const fresh = opened ? cards.indexOf(open.get(opened)!) : -1;
  if (fresh >= 0 && plan.spots[fresh]!.hold >= 0) {
    const { hold: i, at } = plan.spots[fresh]!;
    to = plan.holds[i]!.t + before(plan.holds, i) + at;
  } else {
    const i = plan.holds.findIndex(near);
    if (i >= 0) {
      // In a hold: what is in the middle of the window stays there
      const middle = (c: Card) => Math.abs(top + c.now! + c.h / 2 - s - innerHeight / 2);
      const eye = cards.filter((c) => c.now !== null).sort((a, b) => middle(a) - middle(b))[0];
      const start = plan.holds[i]!.t + before(plan.holds, i);
      to = clamp(eye ? s + plan.spots[cards.indexOf(eye)]!.y - eye.to : start, start, start + plan.holds[i]!.e);
    }
  }
  holds = plan.holds;
  lay(to);
  if (Math.abs(to - s) > 0.5) scrollTo({ top: to, behavior: 'instant' });
  lay();
  keepRef();
  const jump = scrollY - s;
  cancelAnimationFrame(raf);
  const t0 = performance.now();
  const base = top - (side.getBoundingClientRect().top + scrollY);
  cards.forEach((c, i) => {
    c.to = Math.round(plan.spots[i]!.y);
    c.from = c.now === null ? c.to : c.now + jump;
  });
  const step = (t: number) => {
    const k = move && !calm.matches ? clamp((t - t0) / 220, 0, 1) : 1;
    const e = 1 - (1 - k) ** 3;
    for (const c of cards) {
      c.now = c.from + (c.to - c.from) * e;
      c.el.style.transform = `translateY(${base + c.now}px)`;
    }
    lines();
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
/** The day at the top of the window, among those of a month that are drawn. */
const dayHere = (i: number) => [...(boxes[i]?.querySelectorAll<HTMLElement>('.day') ?? [])].findLast((e) => topOf(e) <= LINE);
function day(i = monthHere(), el = dayHere(i)): number {
  if (scrollY < 150 || i < 0) return TODAY;
  return el ? Number(el.dataset.d) : months[i]!.days[0]!.d;
}
/** Says where the page is. Finds the day at the top once, for all that ask on this frame. */
function place() {
  const i = Math.max(0, monthHere());
  const el = dayHere(i);
  if (holds.length) keepRef(el);
  setWhere(day(i, el), scrollY < 150);
  const u = rail.querySelector('u');
  if (!u || !boxes[i]) return;
  const r = boxes[i].getBoundingClientRect();
  u.style.top = `${((i + clamp((LINE - r.top) / r.height, 0, 1)) / months.length) * 100}%`;
}
let waiting = false;
addEventListener('scroll', () => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => { waiting = false; if (holds.length) { lay(); lines(); } place(); });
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
  em.textContent = `${months[i].y} ${months[i].mon}`;
  em.style.top = `${clamp(e.clientY - r.top, 12, r.height - 12)}px`;
}
rail.onpointerdown = (e) => { rail.setPointerCapture(e.pointerId); rail.classList.add('drag'); tip(e); goMonth(at(e).i); };
rail.onpointerup = rail.onpointercancel = () => rail.classList.remove('drag');
rail.onpointermove = (e) => { tip(e); if (rail.hasPointerCapture(e.pointerId)) goMonth(at(e).i); };

$('closeall').addEventListener('confirm', closeAll);
shell({ draw, day: () => day(), go });
