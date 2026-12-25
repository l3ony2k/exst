import { expect, test } from 'vitest';
import { arrange, before, threadAt, type Want } from '../src/client/beside.ts';

const view = { a: 50, b: 950, top: 250, max: 9000 };
const lay = (rows: [y: number, h: number, sy: number][]) => arrange(rows.map(([y, h, sy], n): Want => ({ y, h, sy, n })), view);
const apart = (list: Want[] | [number, number, number][], spots: { y: number }[]) =>
  spots.every((s, i) => !i || s.y >= spots[i - 1]!.y + (list[i - 1] as [number, number, number])[1]);

test('cards that fit in the window do not hold the thread', () => {
  const rows: [number, number, number][] = [[400, 300, 500], [434, 300, 534]];
  const { spots, holds } = lay(rows);
  expect(holds).toEqual([]);
  expect(apart(rows, spots)).toBe(true);
});

test('a tall stack holds the thread until its last card is beside its row', () => {
  const rows: [number, number, number][] = [[400, 700, 300], [434, 700, 334], [468, 200, 368]];
  const { spots, holds } = lay(rows);
  expect(holds).toHaveLength(1);
  expect(apart(rows, spots)).toBe(true);
  // At each card's own moment both it and its row are in the window
  spots.forEach((s, i) => {
    const scroll = holds[0]!.t + s.at;
    const top = view.top + s.y - scroll;
    const row = view.top + rows[i]![0] - threadAt(holds, scroll).v;
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top + rows[i]![1]).toBeLessThanOrEqual(1000);
    expect(row).toBe(rows[i]![2]);
  });
});

test('rows too far apart to be seen together get a hold each, in order', () => {
  const rows: [number, number, number][] = Array.from({ length: 12 }, (_, i) => [400 + i * 200, 800, 500]);
  const { spots, holds } = lay(rows);
  expect(holds.length).toBeGreaterThan(2);
  expect(apart(rows, spots)).toBe(true);
  for (let i = 1; i < holds.length; i++) expect(holds[i]!.t).toBeGreaterThanOrEqual(holds[i - 1]!.t);
});

test('the thread never goes back while the page scrolls on, and ends as far behind as it was held', () => {
  const holds = [{ t: 100, e: 300 }, { t: 250, e: 50 }];
  let last = -1;
  for (let s = 0; s < 900; s += 7) { const { v } = threadAt(holds, s); expect(v).toBeGreaterThanOrEqual(last); last = v; }
  expect(threadAt(holds, 200)).toEqual({ v: 100, hold: 0, into: 100 });
  expect(threadAt(holds, 900).v).toBe(900 - before(holds, 2));
});
