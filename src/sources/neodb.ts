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

// No `completeSince`: a mark that moves to another shelf is not a deleted one.
export const neodb: Source = {
  id: 'neodb',
  every: 30,
  async pull({ NEODB_ACCESS_TOKEN: token }) {
    const entries: (Entry | null)[] = [];
    for (const shelf of Object.keys(ACTS)) {
      const page = await getJson<{ data: Mark[] }>(`https://neodb.social/api/me/shelf/${shelf}?page=1`, token);
      entries.push(...page.data.map(fromMark));
    }
    const reviews = await getJson<{ data: Review[] }>('https://neodb.social/api/me/review/?page=1', token);
    entries.push(...reviews.data.map(fromReview));
    return { entries: entries.filter((e) => e !== null) };
  },
};
