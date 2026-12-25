import { getJson } from '../http.ts';
import type { Entry, Source } from '../types.ts';

interface Item { uuid: string; id: string; category: string; display_title: string; cover_image_url?: string }
export interface Mark {
  shelf_type: string; visibility: number; item: Item; created_time: string;
  comment_text?: string | null; rating_grade?: number | null;
}
export interface Review { uuid: string; id: string; visibility: number; item: Item; created_time: string; title: string; body: string }

const ACTS = { wishlist: 'want', progress: 'doing', complete: 'done', dropped: 'dropped' } as const;

const work = (item: Item, act: NonNullable<Entry['work']>['act'], rating?: number | null): Entry['work'] => ({
  act, kind: item.category, rating: rating ?? undefined, cover: item.cover_image_url || undefined,
});

/** One work can leave a trace on each shelf: wanting a film and seeing it are two moments. */
export function fromMark(m: Mark): Entry | null {
  const act = ACTS[m.shelf_type as keyof typeof ACTS];
  if (m.visibility !== 0 || !act) return null;
  return {
    id: `neodb:${m.item.uuid}:${act}`,
    source: 'neodb',
    at: Date.parse(m.created_time),
    url: m.item.id,
    title: m.item.display_title,
    text: m.comment_text || undefined,
    work: work(m.item, act, m.rating_grade),
  };
}

export function fromReview(r: Review): Entry | null {
  if (r.visibility !== 0) return null;
  return {
    id: `neodb:${r.uuid}:review`,
    source: 'neodb',
    at: Date.parse(r.created_time),
    url: r.id,
    title: r.title,
    text: r.body,
    format: 'md',
    work: work(r.item, 'review'),
  };
}

/** Where a look through all shelves is: which page is next, and the works and reviews seen so far. */
interface Round { since: number; shelf: number; page: number; seen: string[] }
type Page<T> = { data: T[]; pages: number };
const SHELVES = [...Object.keys(ACTS), 'review'];

const stem = (id: string) => id.split(':', 2).join(':');
async function open(shelf: string, page: number, token: string): Promise<{ entries: Entry[]; pages: number }> {
  const review = shelf === 'review';
  const got = await getJson<Page<Mark & Review>>(`https://neodb.social/api/me/${review ? 'review/' : `shelf/${shelf}`}?page=${page}`, token);
  return { entries: got.data.map(review ? fromReview : fromMark).filter((e) => e !== null), pages: got.pages };
}

/**
 * Every visit reads the first page of each shelf, for what is new, and one page more: in about a day that
 * goes through all of them. A mark that moves to another shelf is not a deleted one, so only a work that is
 * on no shelf at all is gone. Private ones count as gone.
 */
export const neodb: Source = {
  id: 'neodb',
  every: 30,
  async pull({ NEODB_ACCESS_TOKEN: token }, state) {
    const round = (state as Round | undefined) ?? { since: Date.now(), shelf: 0, page: 1, seen: [] };
    const entries: Entry[] = [];
    for (const shelf of SHELVES) entries.push(...(await open(shelf, 1, token)).entries);
    const { entries: more, pages } = await open(SHELVES[round.shelf]!, round.page, token);
    const known = new Set(entries.map((e) => e.id));
    entries.push(...more.filter((e) => !known.has(e.id)));
    const seen = [...new Set([...round.seen, ...entries.map((e) => stem(e.id))])];

    const next = round.page < pages ? { ...round, page: round.page + 1, seen } : { ...round, shelf: round.shelf + 1, page: 1, seen };
    if (next.shelf < SHELVES.length) return { entries, state: next };
    return { entries, state: { since: Date.now(), shelf: 0, page: 1, seen: [] } satisfies Round, all: { since: round.since, ids: seen } };
  },
};
