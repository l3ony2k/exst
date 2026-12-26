import { parts, timeOf, toDay, toNum, two } from '../days.ts';
import type { Row, SourceId } from '../types.ts';
import { brief, full, goLink, KEYS, SRC, mark } from '../view/render.ts';
import { esc } from '../view/text.ts';
import { barTop } from '../view/calendar.ts';
import { all, have, isPicked, list, load, monthOf as keyOf, onLoad, picked, START, TODAY } from './data.ts';
import { EASE, IN, unfold } from './motion.ts';
import { glide, halt, leap, twin } from './leap.ts';
import { makeRail, type Slot } from './rail.ts';
import { $, calm, clamp, hint, setWhere, shell, toHere } from './shell.ts';

const CELL = 20; // one day
const strip = $('strip');
const pane = $('pane');
const now = $('now');
const heads = document.querySelector('.heads')!;
const LAST = TODAY - START;
let begun = false; // before that the day to start with is not known
let at = -1; // days back from today
let hit: SourceId | '' = '';
let timer = 0;

const rail = makeRail((f) => {
  const back = Math.min(LAST, Math.floor(f * (LAST + 1)));
  return { at: (back + 0.5) / (LAST + 1), d: TODAY - back };
}, (d, how) => { if (how === 'press') leapTo(d); else { halt(); go(d); } }, (d) => { if (on(d).length) load(keyOf(d)).catch(() => {}); });
const go = (d: number) => { scrollTo({ top: (TODAY - d) * CELL, behavior: 'instant' }); read(); };
/** Goes to a day so that it can be seen which way it is. */
function leapTo(d: number) {
  const off = () => (TODAY - d) * CELL - scrollY;
  if (Math.abs(off()) < innerHeight * 1.5) glide(off, (px) => scrollBy({ top: px, behavior: 'instant' }), () => go(d));
  else void leap({ el: strip, axis: 'Y', way: -Math.sign(off()), copy, jump: () => go(d), wait: on(d).length && !have(keyOf(d)) ? load(keyOf(d)) : undefined });
}
/** The months in the window, in the same place. */
function copy() {
  const c = twin(strip, false);
  const r = strip.getBoundingClientRect();
  const seen = [...strip.querySelectorAll<HTMLElement>('.mo')].map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.bottom > 0 && x.r.top < innerHeight);
  for (const { e } of seen) c.append(twin(e));
  c.classList.add('x-old');
  Object.assign(c.style, { left: `${r.left}px`, width: `${r.width}px`, right: 'auto', padding: `${seen[0]?.r.top ?? 0}px 0 0` });
  strip.after(c);
  return c;
}

const shown = (s: SourceId) => !picked.size || picked.has(s);
const on = (d: number) => KEYS.filter((s) => shown(s) && all.get(s)!.has(d));

function draw() {
  let h = '';
  const full = new Map(list().map((b) => [b.key, b.n]));
  const max = barTop([...full.values()]);
  const slots: Slot[] = [];
  for (let back = 0; back <= LAST;) {
    const p = parts(TODAY - back);
    const n = Math.min(p.day, LAST - back + 1);
    let k = '';
    for (let i = 0; i < n; i++) {
      const d = TODAY - back - i;
      for (const s of on(d)) {
        const count = all.get(s)!.get(d)!;
        const v = s === 'music' ? Math.min(1, count / 40) : count > 1 ? 1 : 0.5;
        const size = s === 'blog' ? 16 : 6 + Math.round(v * 4) * 2;
        k += `<button class="k" tabindex="-1" data-d="${d}" data-s="${s}" aria-label="${SRC[s].name}, ${toDay(d)}" style="top:${i * CELL}px;left:calc(var(--lab) + var(--lane)*${KEYS.indexOf(s)});--z:${size}px${s === 'music' ? `;--o:${(0.3 + 0.6 * v).toFixed(2)}` : ''}"></button>`;
      }
    }
    const year = !back || p.m === 11;
    h += `<div class="mo" style="height:${n * CELL}px"><span${year ? ' class="y"' : ''}>${year ? `${p.y} ` : ''}${p.mon}</span>${k}</div>`;
    slots.push({ top: back / (LAST + 1), size: n / (LAST + 1), n: Math.min(1, (full.get(keyOf(TODAY - back)) ?? 0) / max), y: p.y });
    back += n;
  }
  strip.innerHTML = `${h}<div class="aim" aria-hidden="true" hidden><b></b></div>`;
  rail.draw(slots);
  at = -1;
  if (begun) read();
}
function read() {
  const back = clamp(Math.round(scrollY / CELL), 0, LAST);
  if (back === at) return;
  at = back;
  const d = TODAY - back;
  rail.at((back + 0.5) / (LAST + 1));
  setWhere(d);
  const p = parts(d);
  now.textContent = `${p.mon} ${two(p.day)}`;
  const here = new Set(on(d));
  [...heads.children].forEach((e, i) => e.classList.toggle('on', here.has(KEYS[i]!)));
  clearTimeout(timer);
  if (last < 0) void show(); else timer = setTimeout(show, 50);
}
/** The month of a day that could not be shown. It is shown once it comes. */
let missed = '';
onLoad(() => { if (missed && missed === keyOf(TODAY - at) && have(missed)) { missed = ''; void show(); } });
async function show() {
  const d = TODAY - at;
  const key = keyOf(d);
  const some = on(d).length > 0;
  if (some && !have(key)) {
    // A short wait goes unseen; a longer one says so
    const slow = setTimeout(() => { if (TODAY - at === d) put(d, null, ''); }, 200);
    try { await load(key); } catch { if (TODAY - at === d) { put(d, null, 'This day could not be loaded.'); missed = key; } return; } finally { clearTimeout(slow); }
    if (TODAY - at !== d) return;
  }
  put(d, some ? have(key)!.filter((x) => toNum(x.day) === d && isPicked(x)) : [], 'Nothing was left on this day.');
  // The months around are likely next
  for (const near of [d - 31, d + 31]) if (near >= START && near <= TODAY && on(near).length) load(keyOf(near)).catch(() => {});
}
function put(d: number, rows: Row[] | null, empty: string) {
  // In the order of the day, with the music, which runs under all of it, at the end
  rows = rows && [...rows].sort((a, b) => Number(!!a.music) - Number(!!b.music) || a.at - b.at);
  const item = (x: Row) => `<section class="it${x.source === hit ? ' hit' : ''}" data-s="${x.source}" data-row="${esc(x.id)}"><span class="lok-meta">${mark(x.source)}<span>${SRC[x.source].name}</span><span>${timeOf(x.at)}</span>${goLink(x, 'x-go')}</span>${x.music ? `<p class="sum">${brief(x)}</p>` : ''}${full(x)}</section>`;
  // While they are on their way: what the day holds is known, only the words are missing
  const wait = !rows && !empty;
  const held = wait ? on(d) : KEYS.filter((s) => rows?.some((x) => x.source === s));
  const ghost = (s: SourceId) => `<section class="it" data-s="${s}"><span class="lok-meta">${mark(s)}<span>${SRC[s].name}</span></span><div class="ghost"></div></section>`;
  const count = (s: SourceId) => all.get(s)!.get(d)!;
  const jump = held.map((s) => `<button type="button" data-to="${s}" aria-label="${SRC[s].name}, ${count(s)}">${mark(s)}${count(s)}</button>`).join('');
  const from = pane.offsetHeight; // it may still be on its way from the day before
  pane.innerHTML = `<h2 class="dt"><span>${parts(d).wd} ${toDay(d)}</span><span class="jump">${jump}</span></h2>${wait ? held.map(ghost).join('') : rows?.length ? rows.map(item).join('') : `<p class="none">${empty}</p>`}`;
  if (rows) shorten(rows);
  const h = pane.querySelector<HTMLElement>('.hit');
  pane.scrollTop = 0;
  if (h) pane.scrollTop = under(h);
  if (rows) hit = '';
  document.body.classList.add('ready');
  turn(d, from);
}
/** The card takes the height of the new day, and what is on it comes in from the side of time it is on. */
let last = -1;
let size: Animation | undefined;
function turn(d: number, from: number) {
  const way = last < 0 ? 0 : Math.sign(last - d);
  size?.cancel();
  if (last < 0 || calm.matches) { last = d; return; }
  last = d;
  const to = pane.offsetHeight;
  if (Math.abs(to - from) > 1) size = pane.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: IN, easing: EASE });
  for (const el of pane.children) {
    if (!el.matches('.dt')) el.animate([{ opacity: 0.4, translate: `0 ${way * 14}px` }, { opacity: 1, translate: '0 0' }], { duration: IN, easing: EASE });
  }
}
/** Where the card has to scroll to for a part to start right under its heading, which stays on top. */
const under = (el: HTMLElement) =>
  pane.scrollTop + el.getBoundingClientRect().top - pane.querySelector('.dt')!.getBoundingClientRect().bottom;

/** Songs beyond the first few, and the rest of long posts, wait for a press. */
function shorten(rows: Row[]) {
  const more = (el: Element, words: string, open: () => void) => {
    el.insertAdjacentHTML('beforeend', `<button class="lok-btn all" type="button">${words}</button>`);
    const b = el.lastElementChild as HTMLButtonElement;
    b.onclick = () => { open(); b.remove(); };
  };
  const items = [...pane.querySelectorAll<HTMLElement>('.it')];
  // Songs first, then all is measured at once, then changed: in turns, every one would lay out the page again
  items.forEach((el, i) => {
    const x = rows[i]!;
    if (x.music) {
      const few = rows.length > 1 && hit !== 'music' ? 5 : 12;
      const rest = [...el.querySelectorAll<HTMLElement>('.x-tracks li')].slice(few);
      if (rest.length < 3) return;
      const tail = el.querySelector<HTMLElement>('.x-rest');
      if (tail) rest.push(tail);
      rest.forEach((e) => { e.hidden = true; });
      more(el, 'Show more songs', () => { unfold(() => el.querySelector('.x-tracks')!, () => rest.forEach((e) => { e.hidden = false; })); tail?.remove(); });
    }
  });
  if (rows.length < 2) return;
  const long = items.filter((el, i) => !rows[i]!.music && rows[i]!.source !== hit && el.querySelector('.x-full')!.scrollHeight > 340);
  for (const el of long) {
    el.classList.add('cut');
    more(el, 'Show all', () => unfold(() => el.querySelector('.x-full')!, () => el.classList.remove('cut')));
  }
  for (const el of long) if (el.querySelector('.here')) toHere(el.querySelector('.x-full')!);
}
pane.addEventListener('click', (e) => {
  const to = (e.target as Element).closest<HTMLElement>('[data-to]')?.dataset.to;
  if (!to) return;
  const el = pane.querySelector<HTMLElement>(`.it[data-s="${to}"]`)!;
  pane.scrollTo({ top: under(el), behavior: calm.matches ? 'auto' : 'smooth' });
});
const goBack = (back: number) =>
  scrollTo({ top: back * CELL, behavior: Math.abs(back - at) < 60 && !calm.matches ? 'smooth' : 'auto' });
// A press goes to the day under it, on a square also to its source. Holding on moves the strip.
const backAt = (y: number) => clamp(Math.round((y - strip.getBoundingClientRect().top - parseFloat(getComputedStyle(strip).paddingTop) - CELL / 2) / CELL), 0, LAST);
let held: { y: number; from: number } | null = null;
let moved = false;
strip.onclick = (e) => {
  if (moved) return;
  const k = (e.target as Element).closest<HTMLElement>('.k');
  hit = (k?.dataset.s ?? '') as SourceId | '';
  const back = k ? TODAY - Number(k.dataset.d) : backAt(e.clientY);
  aim(null);
  if (back !== at) goBack(back);
  else if (hit) void show();
};
function aim(y: number | null) {
  const el = strip.querySelector<HTMLElement>('.aim');
  if (!el) return;
  const back = y === null ? at : backAt(y);
  el.hidden = back === at;
  if (el.hidden) return;
  const p = parts(TODAY - back);
  el.style.top = `calc(var(--head) + ${back * CELL}px)`;
  el.firstElementChild!.textContent = `${p.mon} ${two(p.day)}`;
}
strip.onpointerdown = (e) => {
  moved = false;
  if (e.pointerType === 'mouse' && !e.button) held = { y: e.clientY, from: scrollY };
};
strip.onpointermove = (e) => { if (e.pointerType === 'mouse' && !held) aim(e.clientY); };
strip.onpointerleave = () => { aim(null); peek = null; hint(null); };
// What a square holds, before the day is opened
let peek: Element | null = null;
strip.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse' || held) return;
  const on = (e.target as Element).closest<HTMLElement>('.k');
  peek = on;
  if (!on) return hint(null);
  const d = Number(on.dataset.d);
  const show = () => {
    const rows = have(keyOf(d))?.filter((x) => x.source === on.dataset.s && toNum(x.day) === d);
    hint(on, `${parts(d).wd} ${toDay(d)}`, rows, rows ? '' : 'One moment.');
  };
  if (have(keyOf(d))) return show();
  // Only for a pointer that rests: passing over the years asks for nothing
  setTimeout(() => {
    if (peek !== on) return;
    show();
    load(keyOf(d)).then(() => { if (peek === on) show(); }, () => { if (peek === on) hint(null); });
  }, 120);
});
addEventListener('pointermove', (e) => {
  if (!held) return;
  if (!moved && Math.abs(e.clientY - held.y) > 4) { moved = true; aim(null); document.body.classList.add('dragging'); }
  if (moved) scrollTo(0, held.from + held.y - e.clientY);
});
const letGo = () => { held = null; document.body.classList.remove('dragging'); };
// Wherever the scrolling ends, the nearest day comes to rest on its row: never between two
let touched = false;
let rest = 0;
let moving = 0; // when it last did: a page that glides on after a finger is left to it
addEventListener('scroll', () => { moving = performance.now(); }, { passive: true });
function settle() {
  if (performance.now() - moving < 60) return soon(60);
  if (held || touched || document.documentElement.classList.contains('x-panning')) return;
  const y = at * CELL;
  const off = y - scrollY;
  if (Math.abs(off) < 1) return;
  // The page is there at once and the strip follows: slow and even, and a hand that takes over meets no resistance
  scrollTo({ top: y, behavior: 'instant' });
  if (!calm.matches) strip.animate([{ translate: `0 ${off}px` }, { translate: '0 0' }], { duration: 520, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'backwards' });
}
const soon = (ms: number) => { clearTimeout(rest); rest = setTimeout(settle, ms); };
if ('onscrollend' in window) addEventListener('scrollend', () => soon(0));
else addEventListener('scroll', () => soon(140), { passive: true });
addEventListener('touchstart', () => { touched = true; }, { passive: true });
for (const type of ['touchend', 'touchcancel']) addEventListener(type, (e) => { touched = (e as TouchEvent).touches.length > 0; soon(180); });
addEventListener('pointerup', () => soon(60));
addEventListener('pointerup', letGo);
addEventListener('pointercancel', letGo);
addEventListener('blur', letGo);
addEventListener('keydown', (e) => {
  const s = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!s || (e.target as Element).closest('input,#pane,.lok-menu,dialog')) return;
  e.preventDefault();
  let back = at + s;
  while (back > 0 && back < LAST && !on(TODAY - back).length) back += s;
  scrollTo(0, clamp(back, 0, LAST) * CELL);
});
addEventListener('scroll', () => { aim(null); requestAnimationFrame(read); }, { passive: true });
shell({ keeps: true, draw, day: () => TODAY - Math.max(0, at), go, leap: leapTo });
begun = true;
read();
