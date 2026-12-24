import { beforeEach, expect, test } from 'vitest';
import { dayOf, FOLD_NOTE, foldSql, month, overview, save } from '../src/store.ts';
import { syncNext, wait } from '../src/sync.ts';
import type { Entry, Secrets, Source } from '../src/types.ts';
import { testDb } from './d1.ts';

const at = Date.UTC(2026, 0, 10);
const entry = (n: number, over: Partial<Entry> = {}): Entry => ({ id: `status:${n}`, source: 'status', at: at + n * 1000, url: 'https://x', text: `t${n}`, ...over });
let db: D1Database;
beforeEach(() => { db = testDb(); });
const shown = async () => (await month(db, '2026-01')).map((e) => (e.gone ? `${e.id} gone` : e.id));

test('days are cut in UTC+8', () => {
  expect(dayOf(Date.UTC(2026, 0, 1, 15, 59))).toBe('2026-01-01');
  expect(dayOf(Date.UTC(2026, 0, 1, 16))).toBe('2026-01-02');
});

test('the same visit twice writes nothing the second time', async () => {
  expect(await save(db, 'status', { entries: [entry(1), entry(2)] }, 1)).toBe(2);
  expect(await save(db, 'status', { entries: [entry(1), entry(2)] }, 2)).toBe(0);
  expect(await save(db, 'status', { entries: [entry(1, { text: 'edited' })] }, 3)).toBe(1);
  expect((await overview(db)).version).toBe(3);
});

test('a deletion counts on the second check, empties the entry and can be undone', async () => {
  await save(db, 'status', { entries: [entry(1), entry(2), entry(3)] }, 1);
  const without = { entries: [entry(1), entry(3)], completeSince: entry(1).at };
  await save(db, 'status', without, 2);
  expect(await shown()).toEqual(['status:3', 'status:2', 'status:1']);
  await save(db, 'status', without, 3);
  expect(await shown()).toEqual(['status:3', 'status:2 gone', 'status:1']);
  expect((await month(db, '2026-01'))[1]).not.toHaveProperty('text');
  await save(db, 'status', { entries: [entry(2)] }, 4);
  expect(await shown()).toEqual(['status:3', 'status:2', 'status:1']);
});

test('one missed check is forgotten when the entry is seen again', async () => {
  const both = { entries: [entry(1), entry(2)], completeSince: entry(1).at };
  const one = { entries: [entry(1)], completeSince: entry(1).at };
  for (const pull of [both, one, both, one]) await save(db, 'status', pull, 1);
  expect(await shown()).toEqual(['status:2', 'status:1']);
});

test('entries older than the visit are never taken for deleted', async () => {
  await save(db, 'status', { entries: [entry(1), entry(5)] }, 1);
  for (let i = 0; i < 3; i++) await save(db, 'status', { entries: [entry(5)], completeSince: entry(5).at }, 2);
  expect(await shown()).toEqual(['status:5', 'status:1']);
});

test('a post that is only known to exist is neither added nor taken for deleted', async () => {
  await save(db, 'status', { entries: [entry(1), entry(2)] }, 1);
  for (let i = 0; i < 3; i++) await save(db, 'status', { entries: [entry(1)], present: ['status:2', 'status:3'], completeSince: at }, 2);
  expect(await shown()).toEqual(['status:2', 'status:1']);
});

test('threads: found across visits, whole in every month they touch, kept when the first post goes', async () => {
  const late = entry(9, { at: Date.UTC(2026, 1, 3), parent: 'status:2' });
  await save(db, 'status', { entries: [entry(1), entry(2, { parent: 'status:1' })] }, 1);
  await save(db, 'status', { entries: [late, entry(7, { parent: 'status:404' })] }, 2);
  for (const name of ['2026-01', '2026-02']) {
    expect((await month(db, name)).map((e) => [e.id, e.thread])).toEqual([['status:9', 'status:1'], ['status:2', 'status:1'], ['status:1', undefined]]);
  }
  const rest = { entries: [entry(2, { parent: 'status:1' }), late], completeSince: at };
  for (let i = 0; i < 4; i++) await save(db, 'status', rest, 3 + i);
  expect(await shown()).toEqual(['status:9', 'status:2', 'status:1 gone']);
});

test('held entries never come in, nor do replies to them', async () => {
  await db.prepare("INSERT INTO held VALUES ('status:1')").run();
  await save(db, 'status', { entries: [entry(1), entry(2, { parent: 'status:1' }), entry(3)] }, 1);
  expect(await shown()).toEqual(['status:3']);
});

test('plays add up over visits', async () => {
  const play = (n: number) => ({ at: at + n, track: `s${n}`, artist: 'A', url: null });
  await save(db, 'music', { entries: [], listens: [play(1), play(2)] }, 1);
  expect(await save(db, 'music', { entries: [], listens: [play(1), play(2)] }, 2)).toBe(0);
  await save(db, 'music', { entries: [], listens: [play(2), play(3)] }, 3);
  expect((await month(db, '2026-01'))[0]!.music!.plays).toBe(3);
});

test('a source that fails waits longer and does not hold up the others', async () => {
  const secrets = {} as Secrets;
  const bad: Source = { id: 'blog', every: 10, pull: async () => { throw new Error('down'); } };
  const good: Source = { id: 'status', every: 10, pull: async () => ({ entries: [entry(1)] }) };
  expect(await syncNext(db, secrets, 0, [bad, good])).toEqual({ source: 'blog', error: 'down' });
  expect(await syncNext(db, secrets, 1, [bad, good])).toEqual({ source: 'status', changed: 1 });
  expect(await syncNext(db, secrets, 2, [bad, good])).toBeNull();
  expect(await syncNext(db, secrets, 15 * 60_000, [bad, good])).toMatchObject({ source: 'status' });
  expect(await syncNext(db, secrets, 20 * 60_000, [bad, good])).toMatchObject({ source: 'blog' });
  expect(wait(10, 1)).toBe(20 * 60_000);
  expect(wait(10, 99)).toBe(12 * 3_600_000);
});

const quote = (v: string | null) => (v === null ? 'NULL' : `'${v.replaceAll("'", "''")}'`);
const fold = async (ids: string[], choice: Parameters<typeof foldSql>[1], now: number) => {
  for (const sql of foldSql(ids, choice, now, quote).split(';\n')) await db.prepare(sql).run();
};
const folds = async () => Object.fromEntries((await month(db, '2026-01')).map((e) => [e.id, e.fold]));

test('folds: own words, usual words, the warning at the source, and staying open', async () => {
  const pull = { entries: [entry(1), entry(2), entry(3, { warning: 'food' }), entry(4, { warning: 'film' }), entry(5)] };
  await save(db, 'status', pull, 1);
  await fold(['status:1'], { folded: true, note: "it's heavy" }, 2);
  await fold(['status:2'], { folded: true }, 2);
  await fold(['status:4'], { folded: false }, 2);
  const want = { 'status:1': "it's heavy", 'status:2': FOLD_NOTE, 'status:3': 'food', 'status:4': undefined, 'status:5': undefined };
  expect(await folds()).toEqual(want);
  // An edit at the source does not undo a choice.
  await save(db, 'status', { entries: [entry(1, { text: 'edited' })] }, 3);
  expect(await folds()).toEqual(want);
  await fold(['status:1', 'status:4'], null, 4);
  expect(await folds()).toMatchObject({ 'status:1': undefined, 'status:4': 'film' });
});

test('every month that shows a thread is renewed when a part of it changes', async () => {
  const late = entry(9, { at: Date.UTC(2026, 1, 3), parent: 'status:1' });
  await save(db, 'status', { entries: [entry(1), late, entry(5, { at: Date.UTC(2026, 2, 3) })] }, 1);
  const months = async () => (await overview(db)).months;
  await fold(['status:1'], { folded: true }, 2);
  expect(await months()).toEqual({ '2026-01': 2, '2026-02': 2, '2026-03': 1 });
  await save(db, 'status', { entries: [{ ...late, text: 'edited' }] }, 3);
  expect(await months()).toEqual({ '2026-01': 3, '2026-02': 3, '2026-03': 1 });
  for (const now of [4, 5]) await save(db, 'status', { entries: [], present: ['status:9', 'status:5'], completeSince: at }, now);
  expect(await months()).toEqual({ '2026-01': 5, '2026-02': 5, '2026-03': 1 });
});
