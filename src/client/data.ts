import { dayOf, toNum } from '../days.ts';
import type { Overview, Row, SourceId } from '../types.ts';
import { type Block, blocks, unpack } from '../view/calendar.ts';

const first = JSON.parse(document.getElementById('data')!.textContent!) as { overview: Overview; rows: Record<string, Row[]> };
export const overview = first.overview;
export const all = unpack(overview);
export const START = toNum(overview.start);
export const TODAY = Math.max(toNum(dayOf(Date.now())), START);

/** The chosen sources; none chosen means all of them. */
export const picked = new Set<SourceId>();
export const isPicked = (x: Row) => !picked.size || picked.has(x.source);
export const list = (): Block[] => blocks(all, picked);

const months = new Map<string, Row[]>(Object.entries(first.rows));
const asked = new Map<string, Promise<Row[]>>();
const byId = new Map<string, Row>();
const index = (rows: Row[]) => rows.forEach((r) => { byId.set(r.id, r); if (r.pile) index(r.pile); });
[...months.values()].forEach(index);

export const rowOf = (id: string) => byId.get(id);
/** The rows of a month if they are here. */
export const have = (key: string) => months.get(key);
export const loaded = () => [...months.values()].flat();

/** The rows of a month, asked for once. A failure is tried again after a while, then left to the next call. */
export function load(key: string): Promise<Row[]> {
  const here = months.get(key);
  if (here) return Promise.resolve(here);
  let job = asked.get(key);
  if (!job) {
    job = get(key).then((rows) => {
      months.set(key, rows);
      index(rows);
      return rows;
    }).finally(() => asked.delete(key));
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
