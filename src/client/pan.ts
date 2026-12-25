// Moving the page as a canvas is moved in Figma or Photoshop: hold the space bar and drag, or drag with
// the middle button. It works over everything, cards and links too, and presses none of it.
import { calm } from './motion.ts';

/** Called as a drag begins; gives back what takes the way gone since then. */
export type Grab = () => (dx: number, dy: number) => void;

const root = document.documentElement;
/** Where the space bar already means something: words being typed, a menu, a control reached by the keyboard. */
const taken = (t: EventTarget | null) => document.querySelector('dialog[open],:popover-open') !== null
  || (t instanceof Element && (t.closest('input:not([type=radio]),textarea,select') !== null
    || (root.classList.contains('by-key') && t.matches('a,button,input,[tabindex="0"]:not(#tape)'))));

export function pan(grab: Grab) {
  let space = 0; // when the bar went down
  let drag: { id: number; x: number; y: number; to: ReturnType<Grab>; far: boolean; middle: boolean } | null = null;
  let used = false; // for a drag, so that letting go of it turns no page
  let mute = false; // the click that ends a drag

  const look = () => { root.classList.toggle('x-pan', !!space || !!drag); root.classList.toggle('x-panning', !!drag); };
  const stop = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };

  addEventListener('keydown', (e) => {
    if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!space && taken(e.target)) return;
    stop(e);
    if (!e.repeat && !space) { space = e.timeStamp; used = false; look(); }
  }, true);
  addEventListener('keyup', (e) => {
    if (e.key !== ' ' || !space) return;
    stop(e);
    // A tap still turns the page, where there is a page to turn
    if (!used && e.timeStamp - space < 300) scrollBy({ top: (e.shiftKey ? -1 : 1) * (innerHeight - 120), behavior: calm.matches ? 'auto' : 'smooth' });
    space = 0;
    look();
  }, true);

  addEventListener('pointerdown', (e) => {
    mute = false;
    if (e.pointerType !== 'mouse' || drag) return;
    const middle = e.button === 1 && document.querySelector('dialog[open]') === null;
    if (!middle && !(space && e.button === 0)) return;
    e.stopImmediatePropagation();
    used = true;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, to: grab(), far: false, middle };
    look();
  }, true);
  // Keeps the browser from its own scrolling with the middle button, and from selecting words
  addEventListener('mousedown', (e) => { if (drag) stop(e); }, true);
  addEventListener('dragstart', (e) => { if (drag) stop(e); }, true);
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    e.stopImmediatePropagation();
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    drag.far ||= Math.hypot(dx, dy) > 3;
    if (drag.far) drag.to(dx, dy);
  }, true);
  const end = () => {
    if (!drag) return;
    // A middle press that went nowhere is left alone: on a link it opens a tab
    mute = drag.far || !drag.middle;
    drag = null;
    look();
    setTimeout(() => { mute = false; });
  };
  addEventListener('pointerup', end, true);
  addEventListener('pointercancel', end, true);
  addEventListener('blur', () => { end(); space = 0; look(); });
  for (const type of ['click', 'auxclick'] as const) addEventListener(type, (e) => { if (mute) stop(e); }, true);
}
