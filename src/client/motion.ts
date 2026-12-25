// How things move here, everywhere: they grow out of what was pressed and go back into it, a little quicker.
/** Asked once and then kept up to date: asking a media query makes the browser lay out the whole page first. */
export function media(query: string, changed?: () => void) {
  const q = matchMedia(query);
  const now = { matches: q.matches };
  q.addEventListener('change', () => { now.matches = q.matches; changed?.(); });
  return now;
}
export const calm = media('(prefers-reduced-motion:reduce)');
export const IN = 260;
export const OUT = 190;
export const EASE = 'cubic-bezier(.2,.8,.2,1)';
/** The same curve, near enough, for what is drawn frame by frame. */
export const ease = (k: number) => 1 - (1 - Math.max(0, Math.min(1, k))) ** 3;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** A box in the window grows out of a place, or shrinks back into it. What is inside keeps its width and is only uncovered. */
export function grow(el: HTMLElement, small: DOMRect, back = false): Promise<unknown> {
  if (calm.matches) return Promise.resolve();
  const big = el.getBoundingClientRect();
  const frame = (r: DOMRect) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  const how = { duration: back ? OUT : IN, easing: EASE, fill: 'both' as const };
  const way = (a: Keyframe[]) => (back ? a.reverse() : a);
  el.style.setProperty('--w', `${el.clientWidth}px`);
  el.classList.add('x-grow');
  const all = [
    el.animate(way([frame(small), frame(big)]), how),
    ...[...el.children].map((c) => c.animate(back ? [{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 1 }], { ...how, easing: 'linear' })),
  ];
  return all[0]!.finished.catch(() => {}).then(() => {
    // Going back, it is put away by the caller, before it would show at its full size again
    if (back) queueMicrotask(end); else end();
  });
  function end() {
    all.forEach((a) => a.cancel());
    el.classList.remove('x-grow');
  }
}

/** Something gets longer or shorter in its place: `el` finds it, before and after. */
export function unfold(el: () => HTMLElement, change: () => void) {
  const from = el().offsetHeight;
  change();
  const now = el();
  const to = now.offsetHeight;
  // The box on the tape finds its own place when what it holds changes
  if (calm.matches || Math.abs(to - from) < 2 || now.closest('#peek,#read')) return;
  now.animate([{ height: `${from}px`, overflow: 'clip' }, { height: `${to}px`, overflow: 'clip' }], { duration: IN, easing: EASE });
}
