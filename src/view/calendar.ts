// The overview, unpacked: which days have how many lines. The Worker and the browser both use this.
import { parts, toDay, toNum } from '../days.ts';
import type { Overview, SourceId } from '../types.ts';
import { KEYS } from './render.ts';

export interface Block {
  /** "2026-12" */
  key: string;
  y: number;
  mon: string;
  /** Newest first. */
  days: { d: number; n: number }[];
  n: number;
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
  const days = new Map<number, number>();
  for (const [s, list] of all) if (!picked.size || picked.has(s)) for (const [d, n] of list) days.set(d, (days.get(d) ?? 0) + counts(s, n));
  const out: Block[] = [];
  for (const d of [...days.keys()].sort((a, b) => b - a)) {
    const key = toDay(d).slice(0, 7);
    if (out.at(-1)?.key !== key) {
      const p = parts(d);
      out.push({ key, y: p.y, mon: p.mon, days: [], n: 0 });
    }
    const b = out.at(-1)!;
    b.days.push({ d, n: days.get(d)! });
    b.n += days.get(d)!;
  }
  return out;
}
