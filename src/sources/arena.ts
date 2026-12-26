import { getJson } from '../http.ts';
import type { Entry, Source } from '../types.ts';

interface Rich { markdown: string }
interface Size { src: string; width?: number; height?: number }
export interface Block {
  id: number; type: string; title: string | null; slug?: string; owner?: { slug: string };
  state?: string; visibility?: string;
  description?: Rich | null; content?: Rich | null;
  source?: { url: string; title?: string | null } | null;
  attachment?: { url: string; content_type?: string } | null;
  image?: (Size & { alt_text?: string | null; medium?: Size }) | null;
  connection: { connected_at: string };
}

export function fromBlock(b: Block): Entry | null {
  if (b.visibility === 'private') return null;
  const channel = b.type === 'Channel';
  const link = b.source?.url;
  const kind = b.attachment?.content_type?.split('/')[0];
  const picture = b.image && (b.type === 'Image' || b.type === 'Attachment');
  return {
    id: `arena:${channel ? 'channel-' : ''}${b.id}`,
    source: 'arena',
    at: Date.parse(b.connection.connected_at),
    url: channel ? `https://www.are.na/${b.owner?.slug}/${b.slug}` : `https://journal.lok.computer/entry/${b.id}`,
    title: b.title || undefined,
    text: b.content?.markdown || b.description?.markdown || undefined,
    format: 'md',
    media: b.attachment && (kind === 'audio' || kind === 'video')
      ? [{ type: kind, url: b.attachment.url }]
      : picture
        ? [{ type: 'image', url: b.image!.src, thumb: b.image!.medium?.src, w: b.image!.width, h: b.image!.height, alt: b.image!.alt_text || undefined }]
        : undefined,
    card: link && (b.type === 'Link' || b.type === 'Embed')
      ? { url: link, title: b.source!.title || undefined, image: b.image?.medium?.src }
      : undefined,
  };
}

const oldest = (data: Block[]) => (data.length ? Date.parse(data.at(-1)!.connection.connected_at) : undefined);

/** Every visit also reads one older page, to notice what was deleted there. This is where that is. */
interface Step { page: number; at: number }

export const arena: Source = {
  id: 'arena',
  every: 30,
  async pull({ ARENA_ACCESS_TOKEN }, state) {
    const open = async (page: number) => (await getJson<{ data: Block[] }>(
      `https://api.are.na/v3/channels/journaling-and-healing/contents?per=25&page=${page}&sort=created_at_desc`,
      ARENA_ACCESS_TOKEN,
    )).data;
    const data = await open(1);
    const since = oldest(data);
    const step = (state as Step | null | undefined) ?? (since ? { page: 2, at: since } : undefined);
    const older = step ? await open(step.page) : [];
    const from = oldest(older);
    return {
      entries: data.map(fromBlock).filter((e) => e !== null),
      completeSince: since,
      past: step && from ? { from, to: step.at, ids: older.map(fromBlock).flatMap((e) => e?.id ?? []) } : undefined,
      state: step && from ? { page: step.page + 1, at: from } satisfies Step : null,
    };
  },
};
