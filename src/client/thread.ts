import { toDay } from '../days.ts';
import type { Row } from '../types.ts';
import { barTop, type Block } from '../view/calendar.ts';
import { CROSS, full, goLink, SRC, when, mark as badge } from '../view/render.ts';
import { esc } from '../view/text.ts';
import { blockHtml, lineHtml, yearsOf } from '../view/thread.ts';
import { arrange, before, threadAt, type Hold, type Want } from './beside.ts';
import { have, isPicked, list, load, onLoad, picked, rowOf, TODAY } from './data.ts';
import { EASE, ease, IN, media, mix, OUT } from './motion.ts';
import { drift, glide, halt, leap, leaping, over, twin } from './leap.ts';
import { dragging, type How, makeRail, type Stop } from './rail.ts';
import { $, calm, clamp, setWhere, shell, toHere } from './shell.ts';

const line = $('line');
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
  for (const o of [near, far]) { o.disconnect(); boxes.forEach((b) => o.observe(b)); }
  passing.clear();
  around.clear();
  drawRail();
  place();
  reopen();
}

// Months are drawn when they come near: first the days, then, when they arrive, the rows
const near = new IntersectionObserver((seen) => {
  for (const s of seen) {
    const box = s.target as HTMLElement;
    if (!s.isIntersecting) passing.delete(box);
    else if (dragging()) passing.add(box);
    else if (leaping()) { passing.add(box); load(box.dataset.m!).catch(() => {}); rest(100); }
    else { near.unobserve(box); void fill(box); }
  }
}, { rootMargin: '1800px 0px' });
/** Months that fly by while the rail is dragged, drawn only where the hand rests, or that are beside the window during a jump. */
const passing = new Set<HTMLElement>();
let resting = 0;
function rest(ms: number) {
  clearTimeout(resting);
  resting = setTimeout(() => { if (leaping()) return rest(60); for (const box of passing) { near.unobserve(box); void fill(box); } passing.clear(); }, ms);
}
// Far from here they are put away again, so that a long way through the years stays as light as its beginning
const around = new Set<Element>();
const far = new IntersectionObserver((seen) => {
  for (const s of seen) {
    const box = s.target as HTMLElement;
    if (s.isIntersecting) { around.add(box); continue; }
    around.delete(box);
    if (!('full' in box.dataset) || !have(box.dataset.m!) || box.querySelector('.open,:focus')) continue;
    box.style.setProperty('--size', `${s.boundingClientRect.height}px`);
    box.textContent = '';
    delete box.dataset.full;
    near.observe(box);
  }
}, { rootMargin: '9000px 0px' });
/** Months that did not come. They are drawn when they do. */
const late = new Set<HTMLElement>();
onLoad(() => late.forEach((box) => { if (have(box.dataset.m!)) { late.delete(box); if (box.isConnected) near.observe(box); } }));
async function fill(box: HTMLElement) {
  if ('full' in box.dataset) return;
  const i = boxes.indexOf(box);
  const b = months[i]!;
  const newer = i ? months[i - 1]!.days.at(-1)!.d : undefined;
  const put = (rows: Row[] | null) => keepPlace(box, () => { box.innerHTML = blockHtml(b, newer, years, rows); });
  const done = (rows: Row[]) => { put(rows.filter(isPicked)); box.dataset.full = ''; revive(box); };
  const here = have(b.key);
  if (here) return done(here);
  put(null);
  try {
    const rows = await load(b.key);
    if (!box.isConnected) return;
    if (around.has(box)) done(rows);
    else { box.textContent = ''; near.observe(box); }
  } catch {
    late.add(box);
  }
}
// Safari does not hold the page still when something above it changes its height
const ANCHORS = CSS.supports('overflow-anchor', 'auto');
function keepPlace(box: HTMLElement, change: () => void) {
  if (ANCHORS || holds.length) return change();
  const before = box.getBoundingClientRect();
  change();
  if (before.bottom < 0) scrollBy(0, box.getBoundingClientRect().height - before.height);
}

function drawRail() {
  const max = barTop(months.map((m) => m.n));
  const size = 1 / months.length;
  rail.draw(months.map((m, i) => ({ top: i * size, size, n: Math.min(1, m.n / max), y: m.y })));
}
/** Every month is as long on the rail as another, and in it every day as long as its lines are many. */
function stopAt(f: number): Stop | undefined {
  const i = Math.min(Math.floor(f * months.length), months.length - 1);
  const m = months[i];
  if (!m) return;
  let left = (f * months.length - i) * m.lines;
  let k = 0;
  let past = 0;
  while (k < m.days.length - 1 && left >= m.days[k]!.lines) { left -= m.days[k]!.lines; past += m.days[k++]!.lines; }
  // The newest day is under the title: that is the top of the page
  return { at: (i + past / m.lines) / months.length, d: i + k ? m.days[k]!.d : TODAY };
}
/** While it is dragged, months are not drawn for it: the day is looked for where they are, else the month is enough. */
function goRail(d: number, how: How) {
  if (how === 'press') { rest(500); return leapTo(d); }
  halt();
  if (how === 'end') { rest(0); return go(d); }
  rest(120);
  if (d >= TODAY) return go(d);
  const i = months.findIndex((m) => m.days.at(-1)!.d <= d);
  goTo(() => dayIn(i, d));
}
const rail = makeRail(stopAt, goRail, (d) => { const m = months.find((x) => x.days.at(-1)!.d <= d); if (m) load(m.key).catch(() => {}); });

// Open rows: id -> card beside the thread (wide) or null (opened in place)
interface Card extends Want { el: HTMLElement; path: SVGPathElement; /** where it is, and is going, from the top of the thread */ now: number | null; to: number; from: number; rx: number; rh: number; w: number; x: number; /** how much of it is there, and since when it grows or goes */ p: number; born: number; left: number; /** where the line meets it */ lx: number; ly: number }
const wrap = document.querySelector<HTMLElement>('.wrap')!;
const side = $('side');
const hold = $('hold');
const stick = $('stick');
const room = $('room');
const svg = stick.lastElementChild!;
const open = new Map<string, Card | null>();
const gone = new Set<Card>(); // on their way back into their rows
const WIDE = media('(min-width:1300px)', () => { mode(); reopen(); });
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
  if (open.has(id)) shut([id], recOf(id));
  else { open.set(id, null); show(id, true); }
  settle(true, id);
  sync();
}
/** In place, what closes makes the thread shorter. `stay` keeps its row where it is in the window: what is above it is
    closed at once, unseen, and of a long one that was being read only the part in the window is seen to go. */
function shut(ids: string[], stay?: Element | null) {
  const all = () => ids.forEach((id) => drop(id, true));
  if (WIDE.matches || !stay) return all();
  const row = rowBtn(stay).getBoundingClientRect();
  const body = stay.querySelector<HTMLElement>('.body')!;
  const was = body.getBoundingClientRect();
  const read = stay.classList.contains('open') ? row.bottom - was.top : 0; // how much of it is behind its row
  const cut = ids.map(recOf).filter((r) => r && (r === stay ? read > 1 : r.compareDocumentPosition(stay) & Node.DOCUMENT_POSITION_FOLLOWING)) as HTMLElement[];
  wrap.style.overflowAnchor = 'none';
  cut.forEach((r) => r.classList.add('cut'));
  all();
  scrollBy({ top: stay.getBoundingClientRect().top - row.top, behavior: 'instant' });
  cut.forEach((r) => r.classList.remove('cut'));
  if (read > 1 && !calm.matches) {
    const how = { duration: OUT, easing: EASE };
    const rows = `${was.height}px`;
    body.animate([{ height: `${was.height - read}px`, gridTemplateRows: rows, overflow: 'clip' }, { height: '0px', gridTemplateRows: rows, overflow: 'clip' }], how);
    body.firstElementChild!.animate([{ translate: `0 ${-read}px` }, { translate: `0 ${-read}px` }], how);
  }
  setTimeout(() => { if (!holds.length) wrap.style.overflowAnchor = ''; }, IN);
}
function closeAll() {
  shut([...open.keys()], [...line.querySelectorAll('.rec')].find((r) => r.getBoundingClientRect().bottom > BAR + 8));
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
function away(c: Card) { c.el.remove(); c.path.remove(); gone.delete(c); }
function drop(id: string, fade: boolean) {
  const c = open.get(id);
  if (c) {
    sized.unobserve(c.el);
    if (fade && !calm.matches && c.now !== null) {
      c.el.inert = true;
      c.el.classList.remove('hot');
      c.path.classList.remove('hot');
      c.left = performance.now();
      c.born = c.p; // how much there was to go back from
      gone.add(c);
    } else away(c);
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
function show(id: string, fresh = false) {
  const rec = recOf(id);
  const x = rowOf(id);
  if (!rec || !x) return;
  if (WIDE.matches) {
    const r = rowBtn(rec).getBoundingClientRect(); // before anything is added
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
    open.set(id, { el, path, now: null, to: 0, from: 0, rx: 0, rh: 0, y: 0, h: 0, w: 0, x: 0, p: fresh && !calm.matches ? 0 : 1, born: performance.now(), left: 0, lx: 0, ly: 0, sy: clamp(r.top + r.height / 2, BAR + 34, innerHeight - BAR - 34), n: ++opens });
    sized.observe(el);
    const box = el.querySelector<HTMLElement>('.in')!;
    if (box.querySelector('.here')) toHere(box);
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
/** How high the bars are: more under a thumb. */
const BAR = document.querySelector<HTMLElement>('.x-head')!.offsetHeight;
let holds: Hold[] = [];
let opens = 0;
let raf = 0;
/** Whether the title is still there: it waits with the thread. */
const atTop = () => threadAt(holds, scrollY).v < 150;
const threadTop = () => topOf(hold) + scrollY;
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
  wrap.style.overflowAnchor = h ? 'none' : '';
}
// What is at the top of the window, to stay there when the thread above it changes its height
let ref: { d: string; y: number } | null = null;
function keepRef(el = dayHere(monthHere())) {
  ref = el ? { d: el.dataset.d!, y: topOf(el) - topOf(stick) } : null;
}
function lines() {
  const s = scrollY;
  const behind = s - threadAt(holds, s).v; // how far the page is ahead of the thread
  for (const c of [...open.values(), ...gone]) {
    if (c && c.now !== null) c.path.setAttribute('d', `M${c.rx} ${Math.round(c.y) + 0.5}h${10 * c.p}L${c.lx} ${(c.p < 1 ? c.ly : Math.round(c.now)) - behind + 0.5}`);
  }
}
let base = 0; // from the top of the cards' layer to that of the thread
/** Draws a card where it is, and as much of it as there is: it comes out of the end of its row. */
function put(c: Card, t: number, behind: number) {
  const was = c.p;
  if (c.left) c.p = c.born * (1 - ease((t - c.left) / OUT));
  else if (c.p < 1) c.p = t - c.born >= IN ? 1 : ease((t - c.born) / IN);
  const { p, el } = c;
  const s = el.style;
  const top = mix(c.y - c.rh / 2 + behind, c.now!, p);
  c.lx = mix(c.rx, c.x, p);
  c.ly = top + (c.rh / 2) * (1 - p);
  s.left = `${c.lx}px`;
  s.transform = `translateY(${base + top}px)`;
  if (p < 1) {
    el.classList.add('grow');
    s.setProperty('--w', `${c.w - 2}px`);
    s.setProperty('--o', String(clamp((p - 0.35) / 0.5, 0, 1)));
    s.width = `${mix(2, c.w, p)}px`;
    s.height = `${mix(c.rh, c.h, p)}px`;
  } else if (was < 1 || el.classList.contains('grow')) {
    el.classList.remove('grow');
    s.width = `${c.w}px`;
    s.height = '';
    fade(el.querySelector<HTMLElement>('.in')!);
  }
}
let moves = 0; // when the cards last began to make room for each other
function run() {
  cancelAnimationFrame(raf);
  const step = (t: number) => {
    const s = scrollY;
    const behind = s - threadAt(holds, s).v;
    const k = (t - moves) / IN;
    let more = k < 1;
    for (const c of open.values()) {
      if (!c || c.now === null) continue;
      c.now = k < 1 ? mix(c.from, c.to, ease(k)) : c.to;
      put(c, t, behind);
      more ||= c.p < 1;
    }
    for (const c of gone) {
      put(c, t, behind);
      if (t - c.left >= OUT) away(c); else more = true;
    }
    lines();
    if (more) raf = requestAnimationFrame(step);
  };
  step(performance.now());
}
/** Marks the edges a card goes on beyond. */
function fade(box: HTMLElement) {
  box.classList.toggle('up', box.scrollTop > 2);
  box.classList.toggle('down', box.scrollHeight - box.clientHeight - box.scrollTop > 2);
}
/** Puts the cards in their places. The thread stays where it is in the window; a row just opened gets its card beside it. */
function settle(move: boolean, opened?: string) {
  // With no cards there is nothing to place, and to ask where things are would lay out the page for nothing
  if (!open.size && !gone.size && !holds.length) return;
  const s = scrollY;
  const old = threadAt(holds, s);
  const total = before(holds, holds.length);
  if (!WIDE.matches || !open.size) {
    if (holds.length) {
      holds = [];
      lay();
      scrollTo({ top: old.v, behavior: 'instant' });
      for (const c of gone) c.now! += scrollY - s;
      base = threadTop() - (topOf(side) + scrollY);
    }
    if (gone.size) run();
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
    c.rh = r.height;
    c.x = c.rx + LEAD;
    c.y = r.top + r.height / 2 - o.top;
    if (c.w !== w) {
      if (c.w) c.p = 1; // the window changes: no time to grow
      c.el.classList.remove('grow');
      c.el.style.height = '';
      c.el.style.width = `${(c.w = w)}px`;
    }
    if (!c.el.classList.contains('grow')) {
      c.h = c.el.offsetHeight;
      fade(c.el.querySelector<HTMLElement>('.in')!);
    }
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
  const t = performance.now();
  // Under way already, they go on to the new places; else they are there at once
  const glide = !calm.matches && (move || t - moves < IN);
  base = top - (topOf(side) + scrollY);
  cards.forEach((c, i) => {
    c.to = Math.round(plan.spots[i]!.y);
    c.from = c.now === null ? c.to : c.now + jump;
    c.now = c.from;
  });
  for (const c of gone) c.now! += jump;
  moves = glide ? t : -IN;
  run();
}
// Pictures load and far months get their real height: keep the lines on their rows
let tall = 0;
const sized = new ResizeObserver((seen) => {
  let news = false;
  for (const { target } of seen) {
    if (target === line) {
      news ||= line.offsetHeight !== tall;
      tall = line.offsetHeight;
    } else {
      // Growing changes nothing: the place is kept for the whole of it
      const c = [...open.values()].find((x) => x?.el === target);
      news ||= !!c && !c.el.classList.contains('grow') && c.el.offsetHeight !== c.h;
    }
  }
  if (news) settle(false);
});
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
  gone.forEach(away);
  ids.forEach((id) => open.set(id, null));
  revive(line);
  sync();
}
function mode() {
  document.body.classList.toggle('wide', WIDE.matches);
  document.body.classList.toggle('inline', !WIDE.matches);
}
addEventListener('resize', () => { settle(false); sync(); });
mode();

const LINE = 80; // what is under this height is "here"
const topOf = (e: Element) => e.getBoundingClientRect().top - drift();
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
  if (atTop() || i < 0) return TODAY;
  return el ? Number(el.dataset.d) : months[i]!.days[0]!.d;
}
/** Says where the page is. Finds the day at the top once, for all that ask on this frame. */
function place() {
  const i = Math.max(0, monthHere());
  const el = dayHere(i);
  if (holds.length) keepRef(el);
  setWhere(day(i, el), atTop());
  if (!boxes[i]) return;
  const r = boxes[i].getBoundingClientRect();
  rail.at((i + clamp((LINE - r.top + drift()) / r.height, 0, 1)) / months.length);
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
    if (Math.abs(off) > 1) { scrollBy(0, off); still = 0; } else if (!el.matches('.month:not([data-full])')) still += 1;
    if (still < 20 && performance.now() < until) requestAnimationFrame(step);
  };
  step();
}
/** A day, or its month as long as that is not drawn. */
const dayIn = (i: number, d: number) => [...boxes[i]!.querySelectorAll<HTMLElement>('.day')].find((e) => Number(e.dataset.d) <= d) ?? boxes[i];
function go(d: number) {
  if (d >= TODAY) { aim++; return scrollTo(0, 0); }
  const i = months.findIndex((m) => m.days.at(-1)!.d <= d);
  if (i < 0) return goTo(() => boxes.at(-1));
  // It is drawn first, so that the day is found at once; of the others, those that are in the window with it
  const now = (box: HTMLElement) => { near.unobserve(box); around.add(box); void fill(box); };
  now(boxes[i]!);
  goTo(() => dayIn(i, d));
  for (const box of [boxes[i - 1], boxes[i + 1], boxes[i + 2]]) {
    const r = box?.getBoundingClientRect();
    if (r && r.bottom > BAR && r.top < innerHeight) now(box!);
  }
  place();
}
/** Goes to a day so that it can be seen which way it is. */
function leapTo(d: number) {
  aim++;
  const i = months.findIndex((m) => m.days.at(-1)!.d <= d);
  const off = () => (d >= TODAY ? -scrollY : topOf((i < 0 ? boxes.at(-1) : dayIn(i, d)) ?? line) - 60);
  const far = off();
  // While cards hold the thread, scrolling does not move it evenly
  if (!holds.length && Math.abs(far) < innerHeight * 1.5) glide(off, (px) => scrollBy({ top: px, behavior: 'instant' }), () => go(d));
  else {
    const key = months[i]?.key;
    void leap({ el: wrap, axis: 'Y', way: -Math.sign(far), copy, jump: () => go(d), wait: key && !have(key) ? load(key) : undefined });
  }
}
/** What of the thread and of the cards is in the window, in the same place over it. */
function copy() {
  const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  const pane = document.createElement('div');
  pane.className = 'x-old';
  const w = pane.appendChild(twin(wrap, false));
  const s = w.appendChild(twin(stick, false));
  s.style.position = 'relative';
  const parts = [...stick.querySelectorAll(':scope>.hero,:scope>#line>*')].filter(seen);
  const l = twin(line, false);
  let first: Element | undefined;
  let mine: Element | undefined;
  const add = (to: Element, e: Element) => { const c = to.appendChild(twin(e)); if (!mine && !e.matches('.mon')) [first, mine] = [e, c]; };
  for (const e of parts) {
    if (!e.matches('.month') || !e.childElementCount) { add(e.matches('.hero') ? s : l, e); continue; }
    // Of a month only the days that are seen: it can be many windows long
    const m = l.appendChild(twin(e, false));
    for (const k of e.children) if (k.matches('.mon') || seen(k)) add(m, k);
  }
  s.append(l);
  document.body.append(pane);
  // By its margin, so that dates which stick to the top of the window do so in the copy
  const r = wrap.getBoundingClientRect();
  Object.assign(w.style, { margin: '0', translate: 'none', transition: 'none', width: `${r.width}px`, boxSizing: 'border-box', position: 'relative', left: `${r.left}px` });
  if (first && mine) w.style.marginTop = `${topOf(first) - topOf(mine)}px`;
  if (open.size) {
    const lines = s.appendChild(twin(svg as SVGElement));
    over(lines, svg);
    for (const c of side.children) {
      if (!seen(c)) continue;
      const card = w.appendChild(twin(c as HTMLElement));
      over(card, c);
      const from = c.querySelector('.in');
      if (from) card.querySelector('.in')!.scrollTop = from.scrollTop;
    }
  }
  return pane;
}
for (const type of ['wheel', 'touchstart', 'keydown']) addEventListener(type, () => aim++, { passive: true });

$('closeall').addEventListener('confirm', closeAll);
shell({ draw, day: () => day(), go, leap: leapTo });
