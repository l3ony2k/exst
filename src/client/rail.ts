// All the time there is, at the edge of the window, in place of a scrollbar. A bar for every month, a solid
// line where the page is, and under the pointer a dashed one, with its day, where a press goes.
import { $, clamp, dayName } from './shell.ts';

/** From the newest, at 0, to the oldest, at 1. */
export interface Slot { top: number; size: number; /** how full, at most 1 */ n: number; y: number }
export interface Stop { at: number; d: number }

const rail = $('rail');
export const dragging = () => rail.classList.contains('drag');

/** `stopAt` says which day a place on the rail stands for, and where on the rail that day itself is. */
export function makeRail(stopAt: (f: number) => Stop | undefined, go: (d: number, dragged: boolean) => void) {
  const here = document.createElement('u');
  const aim = document.createElement('b');
  const name = aim.appendChild(Object.assign(document.createElement('em'), { className: 'x-goes' }));
  let gone: number | undefined; // the day the drag went to last

  const show = (e: PointerEvent) => {
    const r = rail.getBoundingClientRect();
    const stop = stopAt(clamp((e.clientY - r.top) / r.height, 0, 1));
    aim.classList.toggle('on', !!stop);
    if (!stop) return;
    aim.style.top = `${stop.at * 100}%`;
    // At the ends the name stays on the page
    name.style.top = `${clamp(stop.at * r.height, 12, r.height - 12) - stop.at * r.height - 11}px`;
    name.textContent = dayName(stop.d);
    return stop.d;
  };
  const move = (e: PointerEvent) => {
    const d = show(e);
    if (!dragging() || d === undefined || d === gone) return;
    gone = d;
    go(d, true);
  };
  const end = () => {
    if (!dragging()) return;
    rail.classList.remove('drag');
    if (gone !== undefined) go(gone, false);
    gone = undefined;
  };
  rail.onpointerdown = (e) => {
    if (e.button) return;
    rail.setPointerCapture(e.pointerId);
    rail.classList.add('drag');
    move(e);
  };
  rail.onpointermove = move;
  rail.onpointerup = (e) => { end(); if (e.pointerType !== 'mouse') aim.classList.remove('on'); };
  rail.onpointercancel = () => { end(); aim.classList.remove('on'); };
  rail.onpointerleave = () => { if (!dragging()) aim.classList.remove('on'); };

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
    at(f: number) { here.style.top = `${f * 100}%`; },
  };
}
