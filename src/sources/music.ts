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
      tracks: most([...tracks.values()], (t) => t.plays).slice(0, 30),
    },
  };
}

export const music: Source = {
  id: 'music',
  every: 10,
  async pull() {
    const { payload } = await getJson<{ payload: { listens: RawListen[] } }>(
      'https://api.listenbrainz.org/1/user/lok/listens?count=50',
    );
    return { entries: [], listens: payload.listens.map(fromListen) };
  },
};
