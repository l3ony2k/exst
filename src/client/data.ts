import { dayOf, toDay, toNum } from '../days.ts';
import type { Overview, Row, SourceId } from '../types.ts';
import { type Block, blocks, unpack } from '../view/calendar.ts';

const first = JSON.parse(document.getElementById('data')!.textContent!) as { overview: Overview; first: string[] };
export const overview = first.overview;
export const all = unpack(overview);
export const START = toNum(overview.start);
export const TODAY = Math.max(toNum(dayOf(Date.now())), START);

/** The chosen sources; none chosen means all of them. */
export const picked = new Set<SourceId>();
export const isPicked = (x: Row) => !picked.size || picked.has(x.source);
/** The months that hold something of the chosen sources, newest first. Worked out once per choice. */
let made: { of: string; list: Block[] } | undefined;
export function list(): Block[] {
  const of = [...picked].sort().join();
  if (made?.of !== of) made = { of, list: blocks(all, picked) };
  return made.list;
}
export const monthOf = (d: number) => toDay(d).slice(0, 7);

const months = new Map<string, Row[]>();
const asked = new Map<string, Promise<Row[]>>();
const byId = new Map<string, Row>();
const index = (rows: Row[]) => rows.forEach((r) => { byId.set(r.id, r); if (r.pile) index(r.pile); });

export const rowOf = (id: string) => byId.get(id);
/** The rows of a month if they are here. */
export const have = (key: string) => months.get(key);
export const loaded = () => [...months.values()].flat();

/** Called whenever a month has arrived. */
const heard: (() => void)[] = [];
export const onLoad = (hear: () => void) => void heard.push(hear);

/** The months that did not come, even after trying again. Told on every change. */
export const lost = new Set<string>();
let onLost = () => {};
export const whenLost = (tell: () => void) => { onLost = tell; };

/** The rows of a month, asked for once. A failure is tried again after a while, then left to the next call. */
export function load(key: string): Promise<Row[]> {
  const here = months.get(key);
  if (here) return Promise.resolve(here);
  let job = asked.get(key);
  if (!job) {
    job = get(key).then((rows) => {
      months.set(key, rows);
      index(rows);
      if (lost.delete(key)) onLost();
      heard.forEach((hear) => hear());
      return rows;
    }).catch((error: unknown) => { lost.add(key); onLost(); throw error; }).finally(() => asked.delete(key));
    asked.set(key, job);
  }
  return job;
}
async function get(key: string): Promise<Row[]> {
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(`/api/month/${key}?v=${overview.months[key]}`);
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as Row[];
    } catch (error) {
      if (tries === 2) throw error;
      await new Promise((done) => setTimeout(done, 600 * 3 ** tries));
    }
  }
}

// The page has asked for its newest months already; these take those answers
for (const key of first.first) load(key).catch(() => {});
