// How entries look, as HTML text. The Worker and the browser both use this.
import { dayOf, timeOf } from '../days.ts';
import type { Media, Row, Shown, SourceId } from '../types.ts';
import { briefHtml, emojis, esc, hostOf, mdHtml, OUT, plainHtml, plural, richHtml } from './text.ts';

export const SRC: Record<SourceId, { name: string; short: string; place: string; url: string }> = {
  fediverse: { name: 'Fediverse', short: 'Fedi', place: 'rex.cat/@lok', url: 'https://rex.cat/@lok' },
  bluesky: { name: 'Bluesky', short: 'Bsky', place: 'lok.computer', url: 'https://bsky.app/profile/lok.computer' },
  neodb: { name: 'NeoDB', short: 'Neo', place: 'neodb.social/users/lok', url: 'https://neodb.social/users/lok' },
  arena: { name: 'Are.na', short: 'Are', place: 'journal.lok.computer', url: 'https://journal.lok.computer' },
  music: { name: 'Music', short: 'Music', place: 'listenbrainz.org/user/lok', url: 'https://listenbrainz.org/user/lok/' },
  status: { name: 'Status', short: 'Stat', place: 'status.cafe/users/lok', url: 'https://status.cafe/users/lok' },
  blog: { name: 'Blog', short: 'Blog', place: 'l3on.site', url: 'https://l3on.site' },
};
export const KEYS = Object.keys(SRC) as SourceId[];

export const icon = (d: string) => `<svg class="lok-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
/** The mark of a source. The page holds the drawings, in `icons.ts`. */
export const mark = (s: SourceId) => `<svg class="x-ico" aria-hidden="true"><use href="#i-${s}"/></svg>`;
export const ARROW = '<svg class="lok-icon x-out" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5"/></svg>';
export const UP = icon('M4 10l4-4 4 4');
export const CROSS = icon('M4 4l8 8M12 4l-8 8');

/** Folded entries the reader has opened, until the page is closed. */
export const opened = new Set<string>();

const VERBS: Record<string, [string, string, string]> = {
  book: ['Wants to read', 'Reading', 'Read'],
  music: ['Wants to hear', 'Listening to', 'Heard'],
  podcast: ['Wants to hear', 'Listening to', 'Heard'],
  game: ['Wants to play', 'Playing', 'Played'],
};
function verb(w: NonNullable<Shown['work']>): string {
  const [want, doing, done] = VERBS[w.kind] ?? ['Wants to watch', 'Watching', 'Watched'];
  return { want, doing, done, dropped: 'Dropped', review: 'Reviewed' }[w.act];
}
const pictures = (media: Media[]) => {
  const n = media.filter((m) => m.type === 'image').length;
  return n ? plural(n, 'picture') : media[0]!.type === 'audio' ? 'A sound' : 'A video';
};

export const when = (x: Shown) => `${dayOf(x.at)} ${timeOf(x.at)}`;
/** A page saved in the journal is a way to that page; everything else leads to where it was posted. */
const titleUrl = (x: Shown) => x.card?.url ?? x.url!;

/** One line that stands for a row. */
export function brief(x: Row): string {
  const later = x.later ? '<span class="x-later" aria-label="Later, in a thread:">↳</span> ' : '';
  return later + briefOne(x);
}
/** A line for where there is room for three: a post also shows how it starts. */
export const briefLong = (x: Row) => brief(x) + (x.source === 'blog' && x.text ? ` <span class="x-quiet">${briefHtml(x.text)}</span>` : '');
/** What stays in view after a line that is cut short: the score, or how many posts follow. */
export const more = (x: Row) => score(x) + (x.more ? `<span class="x-more" aria-label="and ${x.more} more">${chain(x)}+${x.more}</span>` : '');
/** A thread as what it is: a dot for every post, on a line. */
export const chain = (x: Row) => (x.more ? `<span class="x-chain" aria-hidden="true">${'<i></i>'.repeat(Math.min(x.more + 1, 9))}</span>` : '');
const score = (x: Row) =>
  x.work?.rating && !x.gone && !(x.fold && !opened.has(x.id)) ? `<span class="x-more" aria-label="${x.work.rating} out of 10">${x.work.rating}/10</span>` : '';
const THINGS: Partial<Record<SourceId, string>> = { neodb: 'mark', arena: 'block', status: 'status' };
function briefOne(x: Row): string {
  if (x.pile) return `<b>${x.pile.length} ${THINGS[x.source] ?? 'post'}${x.source === 'status' ? 'es' : 's'}</b>`;
  if (x.gone) return '<span class="x-quiet">Deleted where it was posted</span>';
  if (x.fold && !opened.has(x.id)) return `<span class="x-quiet">Folded: ${emojis(esc(x.fold), x.emoji)}</span>`;
  if (x.music) {
    const { plays, top, tracks } = x.music;
    const own = tracks.reduce((n, t) => n + (t.artist === top ? t.plays : 0), 0);
    const by = own === plays ? ` by ${top}` : own * 2 >= plays ? `, mostly ${top}` : `, ${top} and others`;
    return plural(plays, 'song') + esc(by);
  }
  if (x.work) return `${verb(x.work)} <b>${esc(x.title!)}</b>`;
  if (x.face) return `${esc(x.face)} ${briefHtml(x.text!)}`;
  if (x.title) return `<b>${esc(x.title)}</b>`;
  if (x.text) return briefHtml(x.text, x.emoji);
  if (x.media) return `<span class="x-quiet">${pictures(x.media)}</span>`;
  return esc(x.card?.title ?? hostOf(x.url!));
}

const closed = (x: Shown) => !!x.gone || (!!x.fold && !opened.has(x.id));
/** What there is to see in a row, small: the pictures of a post and of the ones that follow it, or a cover. */
export function covers(x: Row): string[] {
  if (closed(x)) return [];
  if (x.pile) return x.pile.flatMap((r) => covers(r).slice(0, 1));
  if (x.work) return x.work.cover ? [x.work.cover] : [];
  const posts = x.later || !x.parts ? [x] : x.parts.filter((p, i) => !i || !closed(p));
  const seen = posts.flatMap((p) => (p.media ?? []).flatMap((m) => m.thumb ?? (m.type === 'image' ? m.url : [])));
  return seen.length ? seen : x.card?.image ? [x.card.image] : [];
}

/** The most room a picture takes, in px. */
const TALL = 420;

function mediaHtml(list: Media[], url: string): string {
  const one = (m: Media) => {
    // The room is known before the picture is here, so nothing jumps when it arrives
    const size = m.w && m.h ? ` width="${m.w}" height="${m.h}" style="width:min(100%,${Math.min(m.w, Math.round((TALL * m.w) / m.h))}px);aspect-ratio:${m.w}/${m.h}"` : '';
    const alt = esc(m.alt ?? '');
    if (m.type === 'audio') return `<audio controls preload="none" src="${esc(m.url)}"></audio>`;
    if (m.type === 'image') {
      return `<a href="${esc(m.url)}" ${OUT}${m.alt ? '' : ' aria-label="Open the picture"'}><img src="${esc(m.thumb ?? m.url)}"${size} alt="${alt}" loading="lazy" decoding="async"></a>`;
    }
    const loop = m.type === 'gif' ? ' loop muted' : '';
    // Chrome only plays a stream from elsewhere when it is asked for this way
    const stream = m.url.endsWith('.m3u8') ? ' crossorigin="anonymous"' : '';
    return `<video controls playsinline preload="none"${loop}${stream} data-post="${esc(url)}" src="${esc(m.url)}"${m.thumb ? ` poster="${esc(m.thumb)}"` : ''}${size}${alt ? ` aria-label="${alt}"` : ''}></video>`;
  };
  return `<div class="x-media${list.length > 1 ? ' many' : ''}">${list.map(one).join('')}</div>`;
}

const foldHtml = (x: Shown) =>
  `<div class="x-fold" data-fold="${esc(x.id)}"><p>${emojis(esc(x.fold!), x.emoji)}</p><button class="lok-btn" type="button" data-open="${esc(x.id)}">Open</button></div>`;

const SONGS = 30;
function bodyHtml(x: Shown): string {
  if (x.gone) return '<p class="x-quiet">This was deleted where it was posted. Only its moment is left.</p>';
  if (x.music) {
    const { tracks, top } = x.music;
    // As on a sleeve: who, once, and beside it what. Who was played most comes first.
    const by = [...Map.groupBy(tracks, (t) => t.artist)].map(([who, list]) => ({ who, list, n: list.reduce((n, t) => n + t.plays, 0) })).sort((a, b) => b.n - a.n || Number(b.who === top) - Number(a.who === top));
    const pictures = tracks.some((t) => t.cover);
    const cover = (t: (typeof tracks)[number]) =>
      !pictures ? '' : `<i class="cov">${t.cover ? `<img src="https://i.scdn.co/image/ab67616d00004851${esc(t.cover)}" width="20" height="20" alt="" loading="lazy" decoding="async">` : ''}</i>`;
    const line = (who: string, t: (typeof tracks)[number], first: boolean) =>
      `<li${first ? ' class="who"' : ''}><span${first ? '' : ' class="lok-sr"'}>${esc(who)}</span>${cover(t)}<a href="${esc(t.url ?? x.url!)}" ${OUT}>${esc(t.title)}${t.plays > 1 ? ` <small>×${t.plays}</small>` : ''}</a></li>`;
    // A long day shows its first songs, and the others on request
    const lines = by.flatMap(({ who, list }) => list.map((t, i) => line(who, t, !i)));
    const rest = lines.length > SONGS + 2 ? lines.length - SONGS : 0;
    const items = lines.map((l, i) => (rest && i >= SONGS ? l.replace('<li', '<li hidden') : l)).join('');
    return `<ol class="x-tracks${pictures ? ' covered' : ''}">${items}</ol>${rest ? `<button class="lok-btn x-rest" type="button">Show ${rest} more</button>` : ''}`;
  }
  const text = x.html ? richHtml(x.html, x.emoji) : !x.text ? '' : x.format === 'md' ? mdHtml(x.text) : plainHtml(x.text, x.emoji);
  if (x.work) {
    const w = x.work;
    const facts = `<span class="lok-meta"><span>${esc(w.kind === 'tv' ? 'TV' : w.kind)}</span><span>${verb(w)}</span>${w.rating ? `<span>${w.rating} / 10</span>` : ''}</span>`;
    const pic = w.cover ? `<img src="${esc(w.cover)}" width="80" height="115" alt="" loading="lazy">` : '<span class="x-nocover"></span>';
    return `<div class="x-work">${pic}<div><b><a class="x-title" href="${esc(x.url!)}" ${OUT}>${esc(x.title!)}</a></b>${facts}${text}</div></div>`;
  }
  if (x.face) return `<p class="x-status"><span>${esc(x.face)}</span>${esc(x.text!)}</p>`;
  if (x.source === 'blog') {
    // The box has its size before the picture is here
    const pic = x.card?.image ? `<a class="x-cover" href="${esc(x.url!)}" ${OUT} tabindex="-1" aria-hidden="true"><img src="${esc(x.card.image)}" alt="" loading="lazy" decoding="async"></a>` : '';
    return `${pic}<h3><a class="x-title" href="${esc(x.url!)}" ${OUT}>${esc(x.title!)}</a></h3>${text ? `<div class="x-start">${text}</div>` : ''}${x.minutes ? `<p class="lok-meta">${x.minutes} min read</p>` : ''}`;
  }
  let h = x.title ? `<h3><a class="x-title" href="${esc(titleUrl(x))}" ${OUT}>${esc(x.title)}</a></h3>` : '';
  h += text;
  if (x.media) h += mediaHtml(x.media, x.url!);
  if (x.card) {
    const c = x.card;
    const title = c.title && c.title !== x.title ? `<b>${esc(c.title)}</b>` : '';
    h += `<a class="x-card" href="${esc(c.url)}" ${OUT}>${c.image ? `<img src="${esc(c.image)}" alt="" loading="lazy">` : ''}<span>${title}<small>${esc(hostOf(c.url))}</small></span></a>`;
  }
  return h + countsHtml(x);
}

function countsHtml({ counts: c, source }: Shown): string {
  if (!c) return '';
  const facts = [
    c.replies && `${c.replies.toLocaleString('en')} ${c.replies === 1 ? 'reply' : 'replies'}`,
    c.boosts && plural(c.boosts, source === 'bluesky' ? 'repost' : 'boost'),
    c.likes && plural(c.likes, 'like'),
  ].filter(Boolean);
  return `<p class="lok-meta x-counts">${facts.map((f) => `<span>${f}</span>`).join('')}</p>`;
}

/** Everything a row holds. A folded row only holds its words and a button. */
export function full(x: Row): string {
  const cls = `x-full x-${x.source}`;
  if (x.pile) {
    const time = (r: Row) => (r.work || r.gone ? '' : `<time><a href="${esc(r.url!)}" ${OUT}>${timeOf(r.at)}</a></time>`);
    return `<ol class="${cls} x-pile">${x.pile.map((r) => `<li data-row="${esc(r.id)}">${time(r)}${full(r)}</li>`).join('')}</ol>`;
  }
  if (x.fold && !opened.has(x.id)) return `<div class="${cls}">${foldHtml(x)}</div>`;
  if (!x.parts) return `<div class="${cls}">${bodyHtml(x)}</div>`;
  const part = (p: Shown) => {
    const time = p.gone ? when(p) : `<a href="${esc(p.url!)}" ${OUT}>${when(p)}</a>`;
    // Opening the thread opens its first post; a warning further down still asks.
    const covered = p.fold && p.id !== x.id && p !== x.parts![0] && !opened.has(p.id);
    return `<li${p.id === x.id && x.later ? ' class="here"' : ''}><time>${time}</time>${covered ? foldHtml(p) : bodyHtml(p)}</li>`;
  };
  return `<ol class="${cls} x-parts">${x.parts.map(part).join('')}</ol>`;
}

export const goLink = (x: Shown, cls: string) =>
  x.gone ? '' : `<a class="${cls}" href="${esc(x.url!)}" ${OUT} aria-label="Open on ${esc(hostOf(x.url!))}"><span>${esc(hostOf(x.url!))}</span>${ARROW}</a>`;
