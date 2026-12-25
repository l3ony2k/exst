/**
 * Where the cards beside the thread go, and where the thread waits for them.
 *
 * All places are measured from the top of the thread. When the cards of nearby rows are taller together than
 * the window, the thread stops while the page scrolls on, so that they pass by with their rows still in view.
 * Such a stop is a hold. Everything after one moves down by its length.
 */
export interface Want {
  /** Middle of the row. */
  y: number;
  h: number;
  /** Where in the window the row was when it was opened. */
  sy: number;
  /** Which was opened last: the highest. */
  n: number;
}
export interface Hold { /** How far the thread has scrolled when it stops. */ t: number; /** How long. */ e: number }
export interface View { /** Top and bottom of the free part of the window. */ a: number; b: number; /** The thread's own top on the page. */ top: number; /** The furthest it scrolls. */ max: number }
export interface Spot { /** On the page, from the top of the thread, holds before it counted. */ y: number; /** The hold it passes by in, if any. */ hold: number; /** How far into that hold it is beside its row. */ at: number }

const GAP = 16;
export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** `list` is in the order of the rows. */
export function arrange(list: Want[], v: View): { spots: Spot[]; holds: Hold[] } {
  // Alone, a card sits a little above its row, and wholly in view if it can
  const wish = list.map(({ y, h, sy }) => {
    const seen = y - sy; // the top of the window, then
    const top = Math.max(Math.min(y - Math.min(110, h * 0.4), seen + v.b - h), seen + v.a);
    return Math.max(20 - v.top, clamp(top, y - Math.max(14, h - 30), y - 14));
  });
  // Cards that would overlap form a group, moved as one to where its members are closest to their wishes
  const groups: { from: number; to: number; sum: number; h: number; top: number }[] = [];
  list.forEach((c, i) => {
    let g = { from: i, to: i, sum: wish[i]!, h: c.h + GAP, top: wish[i]! };
    for (let p = groups.at(-1); p && p.top + p.h > g.top; p = groups.at(-1)) {
      groups.pop();
      g = { from: p.from, to: g.to, sum: p.sum + g.sum - p.h * (g.to - g.from + 1), h: p.h + g.h, top: 0 };
      g.top = g.sum / (g.to - g.from + 1);
    }
    groups.push(g);
  });

  const spots: Spot[] = [];
  const holds: Hold[] = [];
  let end = -Infinity; // of the cards so far
  let past = 0; // length of the holds so far
  const newest = (from: number, to: number) => list.slice(from, to + 1).reduce((a, b) => (b.n > a.n ? b : a));
  groups.forEach((g, k) => {
    const room = v.b - v.a;
    if (g.from === g.to || g.h - GAP <= room) {
      let y = g.top;
      if (g.from !== g.to) {
        const seen = newest(g.from, g.to);
        const low = seen.y - seen.sy;
        y = clamp(y, low + v.a, low + v.b - (g.h - GAP));
        y = Math.min(y, (groups[k + 1]?.top ?? Infinity) - g.h);
      }
      y = Math.max(y, end, 20 - v.top);
      for (let i = g.from; i <= g.to; i++) { spots.push({ y: y + past, hold: -1, at: 0 }); y += list[i]!.h + GAP; }
      end = y;
      return;
    }
    // Too tall: start beside the first row, and hold the thread for the rest. One hold serves rows seen together.
    for (let from = g.from; from <= g.to;) {
      let to = from;
      while (to < g.to && list[to + 1]!.y - list[from]!.y < room * 0.7) to++;
      let y = Math.max(end, wish[from]!);
      const ats: number[] = [];
      for (let i = from; i <= to; i++) { ats.push(y - wish[i]!); spots.push({ y: y + past, hold: holds.length, at: 0 }); y += list[i]!.h + GAP; }
      const e = Math.max(0, ...ats);
      ats.forEach((at, i) => { spots[from + i]!.at = clamp(at, 0, e); });
      const seen = newest(from, to);
      holds.push({ t: v.top + seen.y - seen.sy, e });
      past += e;
      end = y - e;
      from = to + 1;
    }
  });
  // Holds come one after the other; the one with the row opened last keeps its place
  const lead = spots[list.indexOf(list.reduce((a, b) => (b.n > a.n ? b : a), list[0]!))]?.hold ?? -1;
  holds.forEach((h) => { h.t = clamp(h.t, 0, v.max); });
  for (let i = lead - 1; i >= 0; i--) holds[i]!.t = Math.min(holds[i]!.t, holds[i + 1]!.t);
  for (let i = 1; i < holds.length; i++) holds[i]!.t = Math.max(holds[i]!.t, holds[i - 1]!.t);
  return { spots, holds };
}

/** Where the thread is when the page has scrolled to `s`. */
export function threadAt(holds: Hold[], s: number): { v: number; hold: number; into: number } {
  let past = 0;
  for (const [hold, h] of holds.entries()) {
    if (s < h.t + past) break;
    if (s <= h.t + past + h.e) return { v: h.t, hold, into: s - h.t - past };
    past += h.e;
  }
  return { v: s - past, hold: -1, into: 0 };
}
/** How much the holds before one add up to. */
export const before = (holds: Hold[], i: number) => holds.slice(0, i).reduce((n, h) => n + h.e, 0);
