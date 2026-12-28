import { type Grab, pan } from './pan.ts';
import { shut } from './kit.ts';
import { calm, unfold } from './motion.ts';
import { parts, toDay, toNum, two } from '../days.ts';
import type { Row, SourceId } from '../types.ts';
import { brief, full, KEYS, more, opened, SRC, mark } from '../view/render.ts';
import { TAKE } from '../view/take.ts';
import { plural } from '../view/text.ts';
import { clamp } from './beside.ts';
import { handed, handOn, list, load, lost, picked, rowOf, START, TODAY, whenLost } from './data.ts';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export { calm, clamp };

/** What is said of a day that a press goes to. */
export const dayName = (d: number) => {
  const p = parts(d);
  return d >= TODAY ? 'Today' : `${p.y} ${p.mon} ${two(p.day)}`;
};

interface View {
  /** Draws everything again, for the chosen sources. */
  draw(): void;
  /** The day in view. */
  day(): number;
  /** Goes to a day, or to the nearest older one that has something. */
  go(d: number): void;
  /** After a reload the view finds its day again by itself, not the browser. */
  keeps?: boolean;
  /** The same, but so that it can be seen which way it is. */
  leap(d: number): void;
  /** Takes hold of the canvas. Without it the page scrolls. */
  grab?: Grab;
}

/** Where a thread went on after a pause, its box starts at the post of that day, not at the first one. */
export function toHere(box: HTMLElement) {
  const here = box.querySelector('.here');
  box.scrollTop = here ? here.getBoundingClientRect().top - box.getBoundingClientRect().top - 12 : 0;
}

/** A few rows as one line each, over what the pointer is on. Null puts it away. */
export function hint(on: Element | null, title = '', rows: Row[] = [], say = '') {
  let box = document.querySelector<HTMLElement>('.x-hint');
  if (!on) return box?.remove();
  if (!box) document.body.insertAdjacentHTML('beforeend', '<div class="x-hint" aria-hidden="true"></div>');
  box = document.querySelector<HTMLElement>('.x-hint')!;
  const few = rows.length > 5 ? 4 : 5;
  const rest = rows.length - few;
  box.innerHTML = `<small>${title}</small>${rows.slice(0, few).map((x) => `<p>${mark(x.source)}<span>${brief(x)}</span>${more(x)}</p>`).join('')}${rest > 0 ? `<small>and ${rest} more</small>` : ''}${say ? `<p>${say}</p>` : ''}`;
  const r = on.getBoundingClientRect();
  const { offsetWidth: w, offsetHeight: h } = box;
  box.style.left = `${clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8)}px`;
  box.style.top = `${r.top - h - 8 > 40 ? r.top - h - 8 : r.bottom + 8}px`;
}
for (const type of ['scroll', 'pointerdown', 'keydown', 'wheel']) addEventListener(type, () => hint(null), { capture: true, passive: true });

// Taking hold of a surface lets go of words selected before, and nothing on it is carried off as a file
const HELD = '#tape,#map,.strip,.rail';
const isHeld = (e: Event) => e.target instanceof Element && e.target.closest(HELD) !== null;
addEventListener('pointerdown', (e) => { if (isHeld(e)) getSelection()?.removeAllRanges(); }, true);
addEventListener('dragstart', (e) => { if (isHeld(e)) e.preventDefault(); });

let perMonth = new Map<string, number>();

export function shell(view: View) {
  // #2026-12-18/blog,neodb
  const [day = '', sources = ''] = location.hash.slice(1).split('/');
  for (const s of sources.split(',')) if (s in SRC) picked.add(s as SourceId);
  const menu = $('srcs');
  const sync = () => {
    if (picked.size === KEYS.length) picked.clear();
    menu.querySelectorAll<HTMLElement>('[data-k]').forEach((b) =>
      b.setAttribute('aria-checked', String(b.dataset.k ? picked.has(b.dataset.k as SourceId) : !picked.size)));
    const names = KEYS.filter((k) => picked.has(k)).map((k) => SRC[k].name);
    $('src').firstElementChild!.textContent = !names.length ? 'All sources' : names.length < 3 ? names.join(', ') : `${names.length} sources`;
    $('src').classList.toggle('is-set', names.length > 0);
    perMonth = new Map(list().map((b) => [b.key, b.n]));
    said = '';
  };
  menu.addEventListener('change', (e) => {
    const k = (e.target as HTMLElement).dataset.k as SourceId | '' | undefined;
    if (k === undefined) return;
    if (!k) picked.clear();
    else if (!picked.delete(k)) picked.add(k);
    const d = view.day();
    sync();
    view.draw();
    view.go(d);
  });
  $('today').onclick = () => view.leap(TODAY);
  // Changing the view keeps the day and the sources
  document.querySelectorAll<HTMLAnchorElement>('.x-view').forEach((a) => {
    const keep = () => { a.hash = `${view.day() === TODAY ? '' : toDay(view.day())}${picked.size ? '/' + [...picked] : ''}`; };
    a.addEventListener('pointerdown', keep);
    a.addEventListener('click', () => { keep(); handOn(view.day()); });
  });
  addEventListener('pagehide', () => handOn(view.day()));
  // Going back shows a kept page without asking the Worker, which otherwise remembers the view for `/`
  addEventListener('pageshow', (e) => { if (e.persisted) document.cookie = `view=${location.pathname.slice(1)}; Path=/; Max-Age=31536000; SameSite=Lax`; });
  pan(view.grab ?? (() => { const y = scrollY; return (_, dy) => scrollTo({ top: y - dy, behavior: 'instant' }); }));
  missing();
  theme();
  take();
  // When each source was last read
  document.querySelector('[data-dialog="info"]')!.addEventListener('click', () => {
    document.querySelectorAll<HTMLElement>('[data-checked]').forEach((e) => {
      const min = Math.max(0, Math.round((Date.now() - Number(e.dataset.checked)) / 60_000));
      e.textContent = min < 1 ? 'just now' : min < 60 ? `${min} min ago` : min < 2880 ? `${Math.round(min / 60)} h ago` : `${Math.round(min / 1440)} d ago`;
    });
  });
  sync();
  view.draw();
  let d = /^\d{4}-\d\d-\d\d$/.test(day) ? toNum(day) : NaN;
  if (view.keeps) {
    history.scrollRestoration = 'manual';
    const how = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (Number.isNaN(d) && handed !== undefined && how && how.type !== 'navigate') d = handed;
  }
  if (d < TODAY) view.go(Math.max(START, d));
  if (location.hash) history.replaceState(null, '', location.pathname);
  // The letters of the cards, before the first one opens: coming in later they would set all the text again
  const letters = () => ['400', '600'].forEach((w) => document.fonts.load(`${w} 14px "IBM Plex Sans"`).catch(() => {}));
  if ('requestIdleCallback' in window) requestIdleCallback(letters, { timeout: 4000 }); else setTimeout(letters, 1500);
  // The first picture is there at once; only what changes after it moves
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('x-live')));
}

/** The badges under Info: a press copies the line that is shown, either HTML to paste or the address of the picture. */
function take() {
  const lines = () => $('info').querySelectorAll<HTMLElement>('[data-file]');
  $('info').addEventListener('change', (e) => {
    const kind = (e.target as HTMLInputElement).value as keyof typeof TAKE;
    for (const l of lines()) { l.textContent = TAKE[kind](l.dataset.file!); l.scrollLeft = 0; }
  });
  $('info').addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-take]');
    if (!b) return;
    b.textContent = (await copy(b.previousElementSibling!.textContent!, b)) ? 'Copied' : 'Failed';
    clearTimeout(Number(b.dataset.timer));
    b.dataset.timer = String(setTimeout(() => { b.textContent = 'Copy'; }, 1600));
  });
}

/** The clipboard is only there over https: elsewhere the old way, from a field beside the button. */
async function copy(text: string, beside: HTMLElement) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    field.style.cssText = 'position:fixed;opacity:0';
    beside.after(field);
    field.select();
    const done = document.execCommand('copy');
    field.remove();
    beside.focus({ preventScroll: true });
    return done;
  }
}

/** Says when part of the time did not load, and tries again when asked or when the network is back. */
function missing() {
  const again = () => lost.forEach((key) => load(key).catch(() => {}));
  whenLost(() => {
    const b = document.getElementById('lost');
    if (!lost.size) return b?.remove();
    if (b) return;
    document.body.insertAdjacentHTML('beforeend', '<button class="lok-btn" id="lost" type="button" role="status">Some of this did not load. Try again</button>');
    $('lost').onclick = again;
  });
  addEventListener('online', again);
}

/** System, light or dark, and the colour set. Only what is not the default is kept, and the browser's own bars go with it. */
function theme() {
  const root = document.documentElement;
  const items = [...$('themes').querySelectorAll<HTMLElement>('[data-set]')];
  const bars = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
  const own = bars.map((m) => m.content); // light, dark
  const show = () => {
    const now = { theme: root.dataset.theme ?? 'system', color: root.dataset.color ?? 'default' };
    for (const b of items) b.setAttribute('aria-checked', String(now[b.dataset.set as keyof typeof now] === b.dataset.to));
    const plain = now.theme === 'system' && now.color === 'default';
    const bar = plain ? '' : getComputedStyle(document.querySelector('.x-head')!).backgroundColor;
    bars.forEach((m, i) => { m.content = bar || own[i]!; });
  };
  // It stays open: one may want to look at a few
  $('themes').addEventListener('click', (e) => {
    const { set, to } = (e.target as Element).closest<HTMLElement>('[data-set]')?.dataset ?? {};
    if (!set || !to) return;
    const first = to === 'system' || to === 'default';
    if (first) delete root.dataset[set];
    else root.dataset[set] = to;
    try {
      if (first) localStorage.removeItem(`lok-${set}`);
      else localStorage.setItem(`lok-${set}`, to);
    } catch { /* storage may be off */ }
    show();
  });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', show);
  show();
}

function agoOf(d: number): string {
  const ago = TODAY - d;
  const years = ago / 365.25;
  return ago > 364 ? `${years.toFixed(years < 9.95 ? 1 : 0)} years ago` : ago ? `${plural(ago, 'day')} ago` : 'today';
}

/** Views call this while they move. */
let said = '';
export function setWhere(d: number, top = d >= TODAY) {
  // Asked on every frame of a move; written only when the answer is another
  const now = `${d} ${top}`;
  if (now === said) return;
  said = now;
  const p = parts(d);
  const w = document.querySelector('.x-where')!.children;
  w[0]!.textContent = `${p.y} ${p.mon}`;
  w[1]!.textContent = plural(perMonth.get(toDay(d).slice(0, 7)) ?? 0, 'trace');
  w[2]!.textContent = agoOf(d);
  document.body.classList.toggle('at-top', top);
  $<HTMLButtonElement>('today').disabled = top;
}

// The last thing used, keyboard or pointer, decides whether focus is shown
for (const type of ['pointerdown', 'keydown'] as const) {
  addEventListener(type, (e) => {
    if (e instanceof KeyboardEvent && !/^(Tab|Enter|Arrow.*|Home|End)$/.test(e.key)) return;
    document.documentElement.classList.toggle('by-key', type === 'keydown');
  }, true);
}
// A press beside a dialog closes it. One that starts inside, to select text, does not.
let beside = false;
const isBeside = (e: MouseEvent) => {
  const t = e.target;
  if (!(t instanceof HTMLDialogElement)) return false;
  const r = t.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
};
addEventListener('pointerdown', (e) => { beside = isBeside(e); }, true);
addEventListener('click', (e) => { if (beside && isBeside(e)) shut(e.target as HTMLDialogElement); });

// Folds and spoilers
document.addEventListener('click', (e) => {
  const t = e.target as Element;
  t.closest('.x-spoil')?.classList.add('shown');
  const songs = t.closest('.x-rest');
  if (songs) {
    const list = [...songs.previousElementSibling!.querySelectorAll<HTMLElement>('li')];
    const first = list.find((l) => l.hidden);
    unfold(() => songs.isConnected ? songs.previousElementSibling as HTMLElement : first!.parentElement!, () => {
      list.forEach((l) => { l.hidden = false; });
      songs.remove();
    });
    first?.querySelector('a')!.focus({ preventScroll: true });
    return;
  }
  const id = t.closest<HTMLElement>('[data-open]')?.dataset.open;
  if (!id) return;
  const box = t.closest('.x-full')!;
  const row = rowOf(box.closest<HTMLElement>('[data-row]')!.dataset.row!)!;
  const holder = box.parentElement!;
  opened.add(id);
  unfold(() => holder.querySelector<HTMLElement>('.x-full')!, () => { box.outerHTML = full(row); });
  // Focus was on the button that is gone now
  const next = holder.querySelector<HTMLElement>('.x-full')!;
  next.tabIndex = -1;
  next.focus({ preventScroll: true });
});
document.addEventListener('keydown', (e) => {
  const t = e.target as Element;
  if ((e.key === 'Enter' || e.key === ' ') && t.matches('.x-spoil:not(.shown)')) { e.preventDefault(); t.classList.add('shown'); }
});
// A picture that is gone at its source leaves an empty frame, a video a way to its post
document.addEventListener('error', (e) => {
  const t = e.target as HTMLElement;
  if (t instanceof HTMLImageElement) {
    if (t.matches('.x-emoji')) t.replaceWith(t.alt);
    else {
      t.classList.add('is-gone');
      // A small one has no room to say so: it is left blank, not broken
      if (!t.matches('.x-img') && !t.src.startsWith('data:')) t.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    }
  } else if (t instanceof HTMLVideoElement && t.error) {
    const a = document.createElement('a');
    Object.assign(a, { className: 'x-video', href: t.dataset.post, target: '_blank', rel: 'noopener', textContent: 'Watch where it was posted' });
    t.replaceWith(a);
  }
}, true);
