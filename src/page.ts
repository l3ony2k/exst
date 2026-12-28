import { dayOf, toNum } from './days.ts';
import { overview, rowsOf } from './store.ts';
import type { Overview, Row, SourceId } from './types.ts';
import { type Block, blocks, unpack } from './view/calendar.ts';
import { frame, headsHtml, MARK, type View, VIEWS } from './view/frame.ts';
import { heroHtml, lineHtml } from './view/thread.ts';

/**
 * Sets the chosen theme and colours before anything is painted, and lets the page be seen without its script when that takes long.
 * Its hash is in the content security policy.
 */
export const THEME = "try{const d=document.documentElement.dataset;for(const k of['theme','color']){const v=localStorage['lok-'+k];if(v)d[k]=v}}catch{}setTimeout(()=>document.querySelector('script[blocking]')?.removeAttribute('blocking'),300)";

/** Lets one view turn into another. In the head, because the browser looks for it before other styles may be there. */
const TURN = '@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}';

/** The cat, the picture shown where the address is shared, and a word to Dark Reader: there is a dark side here already. */
const SITE = 'https://ex.st';
const SAY = "lok's posts, songs, movies and half-formed thoughts from around the web, on one timeline.";
const FACE = `<meta name="description" content="${SAY}">
<link rel="icon" href="/favicon.ico?v=cat" sizes="48x48">
<link rel="icon" href="/icon-192.png?v=cat" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#f0f0f0" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#1a1a1a" media="(prefers-color-scheme:dark)">
<link rel="me" href="mailto:i@ex.st"><link rel="me" href="https://rex.cat/@lok"><meta name="fediverse:creator" content="@lok@rex.cat">
<meta name="darkreader-lock">
<meta property="og:type" content="website"><meta property="og:site_name" content="ex.st"><meta property="og:description" content="${SAY}">
<meta property="og:image" content="${SITE}/og.png"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="A timeline drawn in grey bars, with cards above and below it">
<meta name="twitter:card" content="summary_large_image">`;

/**
 * Visits, counted by lok's own Umami: pages only, and only on ex.st. The day in the address is left out. It is async,
 * not defer: the scripts of the page would wait behind it. The content security policy lets it in by these addresses.
 */
export const STATS = 'https://stats.130170.xyz';
const COUNT = `<script async src="${STATS}/script.js" data-website-id="bf6258d6-25f4-438e-97f2-82bc125a5745" data-domains="ex.st" data-exclude-hash="true"></script>`;

/** The browser asks for the newest months at once, until they hold this many lines. The thread comes with them drawn. */
const ENOUGH = 40;

/** What follows from the overview alone. Kept between requests until the site changes. */
interface Kept {
  version: number;
  all: Map<SourceId, Map<number, number>>;
  list: Block[];
  total: number;
  first: string[];
  thread?: Promise<{ last: Row | undefined; line: string }>;
}
let kept: Kept | undefined;

function derive(o: Overview): Kept {
  const all = unpack(o);
  const list = blocks(all, new Set());
  let lines = 0;
  const first = list.filter((b) => { const take = lines < ENOUGH; lines += b.n; return take; }).map((b) => b.key);
  return { version: o.version, all, list, total: lines, first };
}

/**
 * Fills a template, `thread.html` and so on, with the frame, the overview and, for the thread, its newest months.
 * `bare` is the page at `/`: only what reads a page for its preview gets that, and there it is named after the site.
 */
export async function page(db: D1Database, view: View, template: string, now = Date.now(), bare = false): Promise<string> {
  const o = await overview(db);
  const k = kept?.version === o.version ? kept : (kept = derive(o));
  const thread = view !== 'thread' ? undefined : await (k.thread ??= rowsOf(db, k.first).then((rows) => {
    const byKey = new Map(k.first.map((key, i) => [key, rows[i]]));
    return { last: rows[0]?.[0], line: lineHtml(k.list, (b) => byKey.get(b.key)) };
  }).catch((error: unknown) => { k.thread = undefined; throw error; }));
  const { top, bottom } = frame(view, o, k.all, k.total);
  const asked = k.first.map((key) => `<link rel="preload" as="fetch" crossorigin href="/api/month/${key}?v=${o.months[key]}">`).join('');
  const name = bare ? 'ex.st' : `ex.st (${view})`;
  const address = SITE + (bare ? '/' : VIEWS[view].path);
  const slots: Record<string, string> = {
    head: `${FACE}<meta property="og:title" content="${name}"><meta property="og:url" content="${address}"><link rel="canonical" href="${address}"><style>${TURN}</style><script>${THEME}</script>${asked}${COUNT}`,
    top,
    bottom,
    hero: `<h1>${MARK}</h1><p id="now">${heroHtml(thread?.last, k.total, o.start, toNum(dayOf(now)))}</p>`,
    line: thread?.line ?? '',
    heads: view === 'grid' ? headsHtml() : '',
    data: `<script type="application/json" id="data">${JSON.stringify({ overview: o, first: k.first }).replaceAll('<', '\\u003c')}</script>`,
  };
  // Nothing is shown before the script has put everything in its place, unless that takes long: see THEME
  return template.replace(/<title>.*?<\/title>/, `<title>${name}</title>`).replaceAll('<script type="module"', '<script type="module" blocking="render"').replace(/<!--(\w+)-->/g, (all, name: string) => slots[name] ?? all);
}
