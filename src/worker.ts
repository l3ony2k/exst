import { page, STATS } from './page.ts';
import { monthAt } from './store.ts';
import { syncNext } from './sync.ts';
import type { Secrets } from './types.ts';
import { type View, VIEWS } from './view/frame.ts';

interface Env extends Secrets { DB: D1Database; ASSETS: Fetcher }

/** Whoever has the address may look; search engines are asked to leave it out. */
const UNLISTED = { 'X-Robots-Tag': 'noindex' };

const json = (data: unknown, cache: string, status = 200) =>
  Response.json(data, { status, headers: { ...UNLISTED, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' } });

const SHORT = 'public, max-age=60, stale-while-revalidate=600';
const FOREVER = 'public, max-age=31536000, immutable';
/** Kept for a minute at the edge, never by the browser: a page names files that a deploy replaces. */
const PAGE = 'public, max-age=0, s-maxage=60, must-revalidate';

const PAGE_HEADERS = {
  ...UNLISTED,
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': PAGE,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // The hash is that of THEME in page.ts; a test keeps the two together.
  'Content-Security-Policy': `default-src 'none'; script-src 'self' ${STATS}/script.js 'sha256-DM7Q3Cxmrvdx3RJd/m8ghKR55G0Kny32gG7nqEvuOdY='; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' https: data:; media-src https: blob:; connect-src 'self' ${STATS}/api/send; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
};

const PATHS = new Map(Object.entries(VIEWS).map(([view, v]) => [v.path as string, view as View]));

/**
 * The view looked at last, which is where `/` leads a browser. Browsers say that they are opening a page; what reads it
 * for a preview does not, and gets the thread right there, named `ex.st`. So does a very old browser, and it works.
 * The cookie is set here: Safari forgets what a script sets after a week.
 */
const LAST = 'view';
const remember = (view: View) => `${LAST}=${view}; Path=/; Max-Age=31536000; SameSite=Lax`;
function home(url: URL, request: Request): Response {
  const last = new RegExp(`(?:^|;\\s*)${LAST}=(\\w+)`).exec(request.headers.get('Cookie') ?? '')?.[1];
  const to = last && Object.hasOwn(VIEWS, last) ? last as View : 'thread';
  return new Response(null, { status: 302, headers: { ...UNLISTED, Location: VIEWS[to].path + url.search, 'Cache-Control': 'no-store' } });
}

/** What is kept at the edge is the same for everyone, so the cookie goes on after. */
function seen(response: Response, view: View | undefined): Response {
  if (!view) return response;
  const own = new Response(response.body, response);
  own.headers.append('Set-Cookie', remember(view));
  return own;
}

/**
 * The parts of an address that change the answer. Anything else is dropped, so that it cannot get around the cache.
 * A page also has the build in it: one kept from before a deploy would ask for scripts that are gone.
 */
function keyOf(url: URL): string | null {
  if (url.pathname === '/' || PATHS.has(url.pathname)) return `${url.origin}${url.pathname}?b=${import.meta.env.BUILD}`;
  const v = url.searchParams.get('v');
  if (/^\/api\/month\/\d{4}-(0[1-9]|1[0-2])$/.test(url.pathname)) return url.origin + url.pathname + (v && /^\d{1,15}$/.test(v) ? `?v=${v}` : '');
  return null;
}

/** A template and what it names, read once: they only change with a deploy, which starts anew. */
const templates = new Map<View, Promise<{ html: string; link: string }>>();
function templateOf(view: View, env: Env, origin: string) {
  let job = templates.get(view);
  if (!job) {
    job = env.ASSETS.fetch(`${origin}/${view}.html`).then(async (r) => {
      if (!r.ok) throw new Error(`no template for ${view}: ${r.status}`);
      const html = await r.text();
      // The same files as a header, which can be sent ahead of the page as early hints
      const link = [...html.matchAll(/<link rel="(stylesheet|preload|modulepreload)"([^>]*) href="([^"]+)"/g)].map(([, rel, rest, href]) => {
        const as = rel === 'stylesheet' ? 'style' : /as="(\w+)"/.exec(rest!)?.[1];
        return `<${href}>; rel=${rel === 'modulepreload' ? rel : 'preload'}${as ? `; as=${as}` : ''}${rest!.includes('crossorigin') ? '; crossorigin' : ''}`;
      }).join(', ');
      return { html, link };
    });
    job.catch(() => templates.delete(view));
    templates.set(view, job);
  }
  return job;
}

async function route(url: URL, env: Env): Promise<Response> {
  const bare = url.pathname === '/';
  const view = bare ? 'thread' : PATHS.get(url.pathname);
  if (view) {
    const { html, link } = await templateOf(view, env, url.origin);
    return new Response(await page(env.DB, view, html, Date.now(), bare), { headers: { ...PAGE_HEADERS, ...(link && { Link: link }) } });
  }
  const { rows, current } = await monthAt(env.DB, url.pathname.slice('/api/month/'.length), url.searchParams.get('v'));
  return json(rows, current ? FOREVER : SHORT);
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'method not allowed' }, 'no-store', 405);
    const url = new URL(request.url);
    if (url.pathname === '/' && request.headers.get('Sec-Fetch-Mode') === 'navigate') return home(url, request);
    const key = keyOf(url);
    if (!key) return new Response('Nothing here.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': SHORT } });
    const view = PATHS.get(url.pathname);
    const cache = (caches as unknown as { default: Cache }).default;
    try {
      const hit = await cache.match(key);
      if (hit) return seen(hit, view);
      const response = await route(new URL(key), env);
      if (request.method === 'GET') ctx.waitUntil(cache.put(key, response.clone()));
      return seen(response, view);
    } catch (error) {
      console.error(error);
      if (key.includes('/api/')) return json({ error: 'something broke here' }, 'no-store', 500);
      return new Response('ex.st is having a moment. Try again in a minute.', { status: 500, headers: { ...UNLISTED, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
  },
  async scheduled(_controller, env) {
    const result = await syncNext(env.DB, env);
    if (result) console.log(JSON.stringify(result));
  },
} satisfies ExportedHandler<Env>;
