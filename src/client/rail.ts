// All the time there is, at the edge of the window, in place of a scrollbar. A bar for every month, a solid
// line where the page is, and under the pointer a dashed one, with its day, where a press goes.
import { $, clamp, dayName } from './shell.ts';

/** From the newest, at 0, to the oldest, at 1. */
export interface Slot { top: number; size: number; /** how full, at most 1 */ n: number; y: number }
export interface Stop { at: number; d: number }
/** A press goes there at once; a drag follows the hand; its end is where it was let go. */
export type How = 'press' | 'drag' | 'end';

const rail = $('rail');
export const dragging = () => rail.classList.contains('drag');

/** `stopAt` says which day a place on the rail stands for, and where on the rail that day itself is. */
export function makeRail(stopAt: (f: number) => Stop | undefined, go: (d: number, how: How) => void, ahead: (d: number) => void) {
  const here = document.createElement('u');
  const aim = document.createElement('b');
  const name = aim.appendChild(Object.assign(document.createElement('em'), { className: 'x-goes' }));
  let gone: number | undefined; // the day it went to last
  let from = 0; // where it was pressed
  let pulled = false;

  let waits = 0; // a hand that rests may press: what is there is asked for before

  const show = (e: PointerEvent) => {
    const r = rail.getBoundingClientRect();
    const stop = stopAt(clamp((e.clientY - r.top) / r.height, 0, 1));
    aim.classList.toggle('on', !!stop);
    if (!stop) return;
    aim.style.top = `${stop.at * 100}%`;
    // At the ends the name stays on the page
    name.style.top = `${clamp(stop.at * r.height, 12, r.height - 12) - stop.at * r.height - 11}px`;
    name.textContent = dayName(stop.d);
    clearTimeout(waits);
    waits = window.setTimeout(ahead, 90, stop.d);
    return stop;
  };
  const move = (e: PointerEvent) => {
    const stop = show(e);
    // A hand that trembles does not drag
    if (!dragging() || (!pulled && Math.abs(e.clientY - from) < 4)) return;
    pulled = true;
    if (!stop || stop.d === gone) return;
    gone = stop.d;
    go(gone, 'drag');
  };
  const end = () => {
    if (!dragging()) return;
    rail.classList.remove('drag');
    if (gone !== undefined && pulled) go(gone, 'end');
    gone = undefined;
  };
  rail.onpointerdown = (e) => {
    if (e.button) return;
    rail.setPointerCapture(e.pointerId);
    rail.classList.add('drag');
    from = e.clientY;
    pulled = false;
    const stop = show(e);
    if (!stop) return;
    gone = stop.d;
    go(gone, 'press');
    put(stop.at);
  };
  rail.onpointermove = move;
  rail.onpointerup = (e) => { end(); if (e.pointerType !== 'mouse') aim.classList.remove('on'); };
  rail.onpointercancel = () => { end(); aim.classList.remove('on'); };
  rail.onpointerleave = () => { clearTimeout(waits); if (!dragging()) aim.classList.remove('on'); };

  /** The line stays whole at both ends. */
  const put = (f: number) => { here.style.top = `clamp(1px,${f * 100}%,100% - 1px)`; };

  return {
    draw(slots: Slot[]) {
      let y = 0;
      let last = -9;
      rail.innerHTML = slots.map((m) => {
        const top = m.top * 100;
        // Years with few months would write over each other
        const label = m.y !== y && top - last > 2.4;
        y = m.y;
        if (label) last = top;
        return `${m.n ? `<i style="top:${top}%;height:max(1px,calc(${m.size * 100}% - 1px));width:${4 + 18 * m.n}px"></i>` : ''}${label ? `<span style="top:min(${top}%,100% - 13px)">${m.y}</span>` : ''}`;
      }).join('');
      rail.append(here, aim);
    },
    at: put,
  };
}
