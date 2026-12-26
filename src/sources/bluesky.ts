import { getJson } from '../http.ts';
import { tally } from '../text.ts';
import type { Card, Entry, Media, Source } from '../types.ts';

interface Embed {
  $type: string;
  images?: { thumb: string; fullsize: string; alt: string; aspectRatio?: { width: number; height: number } }[];
  external?: { uri: string; title: string; description: string; thumb?: string };
  playlist?: string; thumbnail?: string; alt?: string; aspectRatio?: { width: number; height: number };
  media?: Embed;
  record?: { uri?: string; author?: { handle: string }; value?: { text?: string }; record?: Embed['record'] };
}
export interface FeedItem {
  reason?: { $type: string };
  post: {
    uri: string;
    author: { did: string };
    labels?: { val: string }[];
    replyCount?: number; repostCount?: number; likeCount?: number;
    embed?: Embed;
    record: {
      createdAt: string; text: string;
      facets?: { index: { byteStart: number; byteEnd: number }; features: { $type: string; uri?: string }[] }[];
      reply?: { root: { uri: string }; parent: { uri: string } };
    };
  };
}

const HANDLE = 'lok.computer';
const key = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

/** Bluesky shortens addresses in the text; the full ones are in the facets. */
export function fullText({ text, facets = [] }: FeedItem['post']['record']): string {
  const links = facets
    .flatMap((f) => f.features.filter((x) => x.uri).map((x) => ({ ...f.index, uri: x.uri! })))
    .sort((a, b) => b.byteStart - a.byteStart);
  if (!links.length) return text;
  const bytes = new TextEncoder().encode(text);
  const read = new TextDecoder();
  let out = '';
  let end = bytes.length;
  for (const { byteStart, byteEnd, uri } of links) {
    if (byteEnd > end || byteStart > byteEnd) continue;
    const label = read.decode(bytes.subarray(byteStart, byteEnd));
    const shortened = uri.replace(/^https?:\/\/(www\.)?/, '').startsWith(label.replace(/^(https?:\/\/)?(www\.)?|(\.\.\.|…)$/g, ''));
    out = (shortened ? uri : `${label} ${uri}`) + read.decode(bytes.subarray(byteEnd, end)) + out;
    end = byteStart;
  }
  return read.decode(bytes.subarray(0, end)) + out;
}

function attachments(embed?: Embed): { media?: Media[]; card?: Card } {
  if (!embed) return {};
  if (embed.images) {
    return {
      media: embed.images.map((i) => ({
        type: 'image', url: i.fullsize, thumb: i.thumb,
        w: i.aspectRatio?.width, h: i.aspectRatio?.height, alt: i.alt || undefined,
      })),
    };
  }
  if (embed.playlist) {
    return {
      media: [{
        type: 'video', url: embed.playlist, thumb: embed.thumbnail,
        w: embed.aspectRatio?.width, h: embed.aspectRatio?.height, alt: embed.alt || undefined,
      }],
    };
  }
  if (embed.external) {
    const { uri, title, description, thumb } = embed.external;
    return { card: { url: uri, title: title || undefined, text: description || undefined, image: thumb } };
  }
  const quoted = embed.record?.record ?? embed.record;
  const card = quoted?.uri?.includes('/app.bsky.feed.post/') && quoted.author
    ? {
        url: `https://bsky.app/profile/${quoted.author.handle}/post/${key(quoted.uri)}`,
        title: `@${quoted.author.handle}`,
        text: quoted.value?.text || undefined,
      }
    : undefined;
  return { ...attachments(embed.media), card };
}

export function fromFeedItem({ reason, post }: FeedItem): Entry | null {
  if (reason?.$type.endsWith('reasonRepost')) return null;
  const { record } = post;
  const own = (uri: string) => uri.startsWith(`at://${post.author.did}/`);
  if (record.reply && !(own(record.reply.root.uri) && own(record.reply.parent.uri))) return null;
  return {
    id: `bluesky:${key(post.uri)}`,
    source: 'bluesky',
    at: Date.parse(record.createdAt),
    url: `https://bsky.app/profile/${HANDLE}/post/${key(post.uri)}`,
    text: fullText(record).trim() || undefined,
    ...attachments(post.embed),
    sensitive: post.labels?.length ? true : undefined,
    counts: tally(post.replyCount, post.repostCount, post.likeCount),
    parent: record.reply && `bluesky:${key(record.reply.parent.uri)}`,
  };
}

const oldest = (feed: FeedItem[]) => {
  const own = feed.filter((f) => !f.reason).map((f) => Date.parse(f.post.record.createdAt));
  return own.length ? Math.min(...own) : undefined;
};

/** Every visit also reads one older page, to notice what was deleted there. This is where that is. */
interface Step { cursor: string; at: number }

export const bluesky: Source = {
  id: 'bluesky',
  every: 15,
  async pull(_, state) {
    const open = (cursor = '') => getJson<{ feed: FeedItem[]; cursor?: string }>(
      `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${HANDLE}&limit=30&filter=posts_with_replies${cursor && `&cursor=${encodeURIComponent(cursor)}`}`,
    );
    const { feed, cursor } = await open();
    const since = oldest(feed);
    const step = (state as Step | null | undefined) ?? (cursor && since ? { cursor, at: since } : undefined);
    const older = step && (await open(step.cursor));
    const from = older && oldest(older.feed);
    return {
      entries: feed.map(fromFeedItem).filter((e) => e !== null),
      completeSince: since,
      past: step && from ? { from, to: step.at, ids: older!.feed.filter((f) => !f.reason).map((f) => `bluesky:${key(f.post.uri)}`) } : undefined,
      state: step && older?.cursor ? { cursor: older.cursor, at: from ?? step.at } satisfies Step : null,
    };
  },
};
