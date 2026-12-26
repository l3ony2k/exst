import { getJson } from '../http.ts';
import type { Entry, Listen, Source, Track } from '../types.ts';

export interface RawListen {
  listened_at: number;
  track_metadata: { track_name: string; artist_name: string; additional_info?: { origin_url?: string; spotify_id?: string; spotify_album_id?: string } };
}

export const fromListen = ({ listened_at, track_metadata: t }: RawListen): Listen => ({
  at: listened_at * 1000,
  track: t.track_name,
  artist: t.artist_name,
  url: t.additional_info?.spotify_id ?? t.additional_info?.origin_url ?? null,
  album: /\/album\/(\w+)$/.exec(t.additional_info?.spotify_album_id ?? '')?.[1] ?? null,
});

/** The id of an album's picture, '' when it has none. The part before it only sets the size. */
export async function coverOf(album: string): Promise<string> {
  const { thumbnail_url: url } = await getJson<{ thumbnail_url?: string }>(
    `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/album/${album}`)}`,
  );
  return /\/ab67616d0000[0-9a-f]{4}([0-9a-f]{24})$/.exec(url ?? '')?.[1] ?? '';
}

/** Everything played on one day, most played first. */
export function dayOfMusic(day: string, listens: Listen[]): Entry {
  const tracks = new Map<string, Track>();
  const artists = new Map<string, number>();
  let last = 0;
  for (const l of listens) {
    const key = `${l.track}\n${l.artist}`;
    const track = tracks.get(key);
    if (track) { track.plays += 1; track.cover ??= l.cover || undefined; }
    else tracks.set(key, { title: l.track, artist: l.artist, url: l.url ?? undefined, plays: 1, cover: l.cover || undefined });
    artists.set(l.artist, (artists.get(l.artist) ?? 0) + 1);
    last = Math.max(last, l.at);
  }
  const most = <T>(list: T[], n: (x: T) => number) => list.sort((a, b) => n(b) - n(a));
  return {
    id: `music:${day}`,
    source: 'music',
    at: last,
    url: 'https://listenbrainz.org/user/lok/',
    music: {
      plays: listens.length,
      top: most([...artists], (a) => a[1])[0]?.[0] ?? '',
      tracks: most([...tracks.values()], (t) => t.plays),
    },
  };
}

/** Everything up to `until` is here. After a long break there is more than one page since then: `back` is how far down it has been read. In seconds. */
interface Reached { until: number; back?: number }

export const music: Source = {
  id: 'music',
  every: 10,
  async pull(_, state) {
    const open = async (query: string) =>
      (await getJson<{ payload: { listens: RawListen[] } }>(`https://api.listenbrainz.org/1/user/lok/listens?${query}`)).payload.listens;
    const old = state as Reached | undefined;
    const top = await open('count=50');
    if (!top.length) return { entries: [] };
    const until = old?.until;
    let back: number | undefined = until === undefined ? undefined : (old?.back ?? top.at(-1)!.listened_at);
    for (let pages = 0; until !== undefined && back !== undefined && back > until && pages < 2; pages++) {
      const more = await open(`count=100&max_ts=${back}`);
      top.push(...more);
      back = more.at(-1)?.listened_at;
    }
    const caught = until === undefined || back === undefined || back <= until;
    return {
      entries: [],
      listens: top.map(fromListen),
      state: (caught ? { until: top[0]!.listened_at } : { until, back }) satisfies Reached,
    };
  },
};
