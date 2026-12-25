// The overview, unpacked: which days have how many lines. The Worker and the browser both use this.
import { DAY, parts, PILE, toNum, two } from '../days.ts';
import type { Overview, SourceId } from '../types.ts';
import { KEYS } from './render.ts';

export interface Block {
  /** "2026-12" */
  key: string;
  y: number;
  mon: string;
  /** Newest first. */
  days: { d: number; n: number; lines: number }[];
  n: number;
  /** How many lines that takes: a pile is one. */
  lines: number;
}

export type Picked = ReadonlySet<SourceId>;
export const counts = (source: SourceId, n: number) => (source === 'music' ? 1 : n);

/** Per source, day to number. For music, the number of plays. */
export function unpack(o: Overview): Map<SourceId, Map<number, number>> {
  const start = toNum(o.start);
  return new Map(KEYS.map((s) => {
    const days = new Map<number, number>();
    const list = o.days[s] ?? [];
    for (let i = 0, d = start; i < list.length; i += 2) days.set((d += list[i]!), list[i + 1]!);
    return [s, days];
  }));
}

/** The height of full bars. A few days of bulk imports would flatten all the others, so the top is cut off. */
export function barTop(values: number[]): number {
  const some = values.filter(Boolean).sort((a, b) => a - b);
  return Math.max(1, some[Math.floor(some.length * 0.97)] ?? 1);
}

/** The months that have something to show, newest first. No sources picked means all of them. */
export function blocks(all: Map<SourceId, Map<number, number>>, picked: Picked): Block[] {
  const days = new Map<number, { d: number; n: number; lines: number }>();
  for (const [s, list] of all) {
    if (picked.size && !picked.has(s)) continue;
    for (const [d, v] of list) {
      const n = counts(s, v);
      const day = days.get(d) ?? { d, n: 0, lines: 0 };
      day.n += n;
      day.lines += n > PILE ? 1 : n;
      days.set(d, day);
    }
  }
  const out: Block[] = [];
  let first = Infinity; // of the month that is being filled
  let b!: Block;
  for (const d of [...days.keys()].sort((a, b) => b - a)) {
    if (d < first) {
      const p = parts(d);
      first = d - p.day + 1;
      out.push((b = { key: `${p.y}-${two(p.m + 1)}`, y: p.y, mon: p.mon, days: [], n: 0, lines: 0 }));
    }
    const day = days.get(d)!;
    b.days.push(day);
    b.n += day.n;
    b.lines += day.lines;
  }
  return out;
}

/** What every year from `from` to `to` holds of one source. */
export function perYear(source: SourceId, days: Map<number, number>, from: number, to: number): number[] {
  const starts = Array.from({ length: to - from + 2 }, (_, i) => Date.UTC(from + i, 0, 1) / DAY);
  const n = Array<number>(to - from + 1).fill(0);
  // Days are in order, oldest first
  let y = 0;
  for (const [d, v] of days) {
    while (d >= starts[y + 1]!) y++;
    n[y]! += counts(source, v);
  }
  return n;
}
