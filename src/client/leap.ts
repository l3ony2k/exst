// Going to another day in one press. What is near is scrolled to. What is far is not scrolled through: a copy of what
// is in the window and what is wanted are laid end to end and pass by as one strip, one window long. So nothing
// goes away or comes back on the way, and ten years cost the same as a month.
import { calm, ease } from './motion.ts';

const TIME = 480;
const WAY = 'cubic-bezier(.45,0,.1,1)';
let on: { el: HTMLElement; all: Animation[]; old: HTMLElement; pinned: HTMLElement[]; clip(): void } | null = null;
let gliding = 0;
let turn = 0; // a jump that waits is made only if nothing else was asked for since
const root = document.documentElement;

/** Stops where it is. A jump that has not been made yet is not made. */
export function halt() {
  turn++;
  cancelAnimationFrame(gliding);
  gliding = 0;
  root.classList.remove('x-leap');
  if (!on) return;
  const was = on;
  on = null;
  was.all.forEach((a) => a.cancel());
  was.old.remove();
  was.el.style.clipPath = '';
  was.pinned.forEach((e) => { e.style.contentVisibility = ''; });
}

/** While it moves, what is not in the window can wait. */
export const leaping = () => !!on;
/** How far down a thing is from its place while it comes in, for what measures the page meanwhile. */
export const drift = () => (on ? new DOMMatrixReadOnly(getComputedStyle(on.el).transform).m42 : 0);

export interface Leap {
  /** what moves */
  el: HTMLElement;
  axis: 'X' | 'Y';
  /** 1 when what is on the page has to go down or right, -1 when up or left */
  way: number;
  /** puts a copy of what is in the window where the original is */
  copy(): HTMLElement;
  jump(): void;
  /** what the other day needs, if it is not here yet: worth a short wait, not a long one */
  wait?: Promise<unknown> | undefined;
}
export async function leap({ el, axis, way, copy, jump, wait }: Leap) {
  if (calm.matches) { halt(); return jump(); }
  const me = ++turn;
  if (wait) {
    await Promise.race([wait.catch(() => {}), new Promise((r) => setTimeout(r, 220))]);
    if (me !== turn) return;
  }
  const old = copy();
  halt();
  old.inert = true;
  old.setAttribute('aria-hidden', 'true');
  jump();
  // What comes in is drawn before it is in the window
  const inside = (r: DOMRect) => r.bottom > 0 && r.top < innerHeight;
  const pinned = [...el.querySelectorAll<HTMLElement>('.month,.mo')].filter((e) => inside(e.getBoundingClientRect()));
  pinned.forEach((e) => { e.style.contentVisibility = 'visible'; });
  root.classList.add('x-leap');
  const far = (axis === 'X' ? innerWidth : innerHeight) * way;
  const move = (e: Element, a: number, b: number) => e.animate([{ transform: `translate${axis}(${a}px)` }, { transform: `translate${axis}(${b}px)` }], { duration: TIME, easing: WAY, fill: 'forwards' });
  const all = [move(old, 0, far), move(el, -far, 0)];
  // It is longer than the window: what is beyond would lie over what leaves
  const clip = () => {
    const r = el.getBoundingClientRect();
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    const [x, y] = [r.left - m.m41, r.top - m.m42];
    el.style.clipPath = axis === 'X' ? `inset(0 ${x + r.width - innerWidth}px 0 ${-x}px)` : `inset(${-y}px -100vw ${y + r.height - innerHeight}px)`;
  };
  on = { el, all, old, pinned, clip };
  clip();
  all[1]!.onfinish = halt;
}

/** A copy that is there at once, with its pictures, and that nothing finds by name. */
export function twin<T extends Element>(el: T, deep = true): T {
  const c = el.cloneNode(deep) as T;
  for (const i of c.querySelectorAll('img')) { i.loading = 'eager'; i.decoding = 'sync'; }
  return c;
}
/** Moves a copy to where the original is. */
export function over(copy: HTMLElement | SVGElement, el: Element) {
  const a = el.getBoundingClientRect();
  const b = copy.getBoundingClientRect();
  copy.style.translate = `${a.left - b.left}px ${a.top - b.top}px`;
}

/** Scrolls there. `off` is how far it still is, asked anew on every frame, as things on the way may change their size. */
export function glide(off: () => number, by: (px: number) => void, done: () => void) {
  halt();
  const all = off();
  if (calm.matches || Math.abs(all) < 2) return done();
  const time = Math.min(520, 280 + Math.abs(all) / 5);
  let start = 0;
  const step = (t: number) => {
    start ||= t;
    const k = (t - start) / time;
    if (k >= 1) { gliding = 0; return done(); }
    by(off() - all * (1 - ease(k)));
    gliding = requestAnimationFrame(step);
  };
  gliding = requestAnimationFrame(step);
}

addEventListener('scroll', () => on?.clip(), { passive: true, capture: true });
// A hand on the page comes first
for (const type of ['wheel', 'touchstart', 'keydown']) addEventListener(type, () => { if (gliding) halt(); }, { passive: true });
addEventListener('pointerdown', (e) => {
  if ((on || gliding) && !(e.target as Element).closest('.rail,#map,#today')) halt();
}, true);
