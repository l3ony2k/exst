import { getJson } from '../http.ts';
import { isRich, plain, tally } from '../text.ts';
import type { Entry, Media, Source } from '../types.ts';

export interface Status {
  id: string; created_at: string; url: string; visibility: string; content: string;
  reblog: unknown; local_only?: boolean; sensitive: boolean; spoiler_text: string;
  in_reply_to_id: string | null; in_reply_to_account_id: string | null;
  account: { id: string };
  replies_count?: number; reblogs_count?: number; favourites_count?: number;
  emojis?: { shortcode: string; url: string }[];
  application?: { name: string } | null;
  media_attachments: {
    type: string; url: string; preview_url: string | null; description: string | null;
    meta?: { original?: { width?: number; height?: number } } | null;
  }[];
  card?: { url: string; title: string; description: string; image: string | null } | null;
}

/** Apps that repost what another source here already has. */
const REPOSTERS = new Set(['EchoFeed', 'arena2gts']);
const MEDIA: Record<string, Media['type']> = { image: 'image', gifv: 'gif', video: 'video', audio: 'audio' };

export function fromStatus(s: Status, allow = ['public']): Entry | null {
  if (s.reblog || s.local_only || !allow.includes(s.visibility)) return null;
  if (s.in_reply_to_id && s.in_reply_to_account_id !== s.account.id) return null;
  if (REPOSTERS.has(s.application?.name ?? '')) return null;
  const media = s.media_attachments.filter((m) => MEDIA[m.type]).map((m): Media => ({
    type: MEDIA[m.type]!,
    url: m.url,
    thumb: m.preview_url ?? undefined,
    w: m.meta?.original?.width,
    h: m.meta?.original?.height,
    alt: m.description || undefined,
  }));
  return {
    id: `fediverse:${s.id}`,
    source: 'fediverse',
    at: Date.parse(s.created_at),
    url: s.url,
    text: plain(s.content) || undefined,
    html: isRich(s.content) ? s.content : undefined,
    media: media.length ? media : undefined,
    card: s.card && !media.length
      ? { url: s.card.url, title: s.card.title || undefined, text: s.card.description || undefined, image: s.card.image ?? undefined }
      : undefined,
    warning: s.spoiler_text || undefined,
    sensitive: s.sensitive || undefined,
    emoji: s.emojis?.length ? Object.fromEntries(s.emojis.map((e) => [e.shortcode, e.url])) : undefined,
    counts: tally(s.replies_count, s.reblogs_count, s.favourites_count),
    parent: s.in_reply_to_id ? `fediverse:${s.in_reply_to_id}` : undefined,
  };
}

const API = 'https://rex.cat/api/v1/accounts';
const ACCOUNT = '01QQK4FHH1T4CDKX7SYB35KPSF';

const OPEN = new Set(['public', 'unlisted']);

/** Every visit also reads one older page, to notice what was deleted there: about half a day for all of them. This is where that is. */
interface Step { id: string; at: number }

export const fediverse: Source = {
  id: 'fediverse',
  every: 15,
  async pull({ FEDI_ACCESS_TOKEN }, state) {
    const open = (before = '') => getJson<Status[]>(`${API}/${ACCOUNT}/statuses?limit=40&exclude_reblogs=true${before && `&max_id=${before}`}`, FEDI_ACCESS_TOKEN);
    const list = await open();
    const top = list.at(-1);
    const step = (state as Step | null | undefined) ?? (top && { id: top.id, at: Date.parse(top.created_at) });
    const older = step ? await open(step.id) : [];
    const end = older.at(-1);
    const next: Step | null = end ? { id: end.id, at: Date.parse(end.created_at) } : null;
    return {
      entries: list.map((s) => fromStatus(s)).filter((e) => e !== null),
      // An unlisted post may have been let in by hand.
      present: list.filter((s) => s.visibility === 'unlisted').map((s) => `fediverse:${s.id}`),
      completeSince: top && Date.parse(top.created_at),
      past: step && next ? { from: next.at, to: step.at, ids: older.filter((s) => OPEN.has(s.visibility)).map((s) => `fediverse:${s.id}`) } : undefined,
      state: next,
    };
  },
};
