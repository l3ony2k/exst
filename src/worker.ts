import { page } from './page.ts';
import { month, overview, toRows, versionOf } from './store.ts';
import { syncNext } from './sync.ts';
import type { Secrets } from './types.ts';
import { type View, VIEWS } from './view/frame.ts';

interface Env extends Secrets { DB: D1Database; ASSETS: Fetcher }

const json = (data: unknown, cache: string, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' } });

const SHORT = 'public, max-age=60, stale-while-revalidate=600';
const FOREVER = 'public, max-age=31536000, immutable';
/** Kept for a minute at the edge, never by the browser: a page names files that a deploy replaces. */
const PAGE = 'public, max-age=0, s-maxage=60, must-revalidate';

const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': PAGE,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // The hash is that of THEME in page.ts; a test keeps the two together.
  'Content-Security-Policy': "default-src 'none'; script-src 'self' 'sha256-29JAN37DoPKPlf7nMP+6NXhv+iLNt9uDwmAKb8C39pI='; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' https: data:; media-src https: blob:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

const PATHS = new Map(Object.entries(VIEWS).map(([view, v]) => [v.path as string, view as View]));

/** The parts of an address that change the answer. Anything else is dropped, so that it cannot get around the cache. */
function keyOf(url: URL): string | null {
  const v = url.searchParams.get('v');
  if (PATHS.has(url.pathname) || url.pathname === '/api/overview') return url.origin + url.pathname;
  if (/^\/api\/month\/\d{4}-(0[1-9]|1[0-2])$/.test(url.pathname)) return url.origin + url.pathname + (v && /^\d{1,15}$/.test(v) ? `?v=${v}` : '');
  return null;
}

async function route(url: URL, env: Env): Promise<Response> {
  const view = PATHS.get(url.pathname);
  if (view) {
    const template = await env.ASSETS.fetch(new URL(`/${view}.html`, url));
    if (!template.ok) throw new Error(`no template for ${view}: ${template.status}`);
    return new Response(await page(env.DB, view, await template.text()), { headers: PAGE_HEADERS });
  }
  if (url.pathname === '/api/overview') return json(await overview(env.DB), SHORT);

  const name = url.pathname.slice('/api/month/'.length);
  const [entries, latest] = await Promise.all([
    month(env.DB, name),
    env.DB.prepare("SELECT MAX(updated) AS version FROM entries WHERE day >= ?1 || '-01' AND day <= ?1 || '-31'").bind(name).first<{ version: number | null }>(),
  ]);
  // Only the address with the current version may be kept for good.
  const current = latest!.version !== null && url.searchParams.get('v') === String(versionOf(latest!.version));
  return json(toRows(entries, name), current ? FOREVER : SHORT);
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'method not allowed' }, 'no-store', 405);
    const key = keyOf(new URL(request.url));
    if (!key) return new Response('Nothing exists here.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': SHORT } });
    const cache = (caches as unknown as { default: Cache }).default;
    try {
      const hit = await cache.match(key);
      if (hit) return hit;
      const response = await route(new URL(key), env);
      if (request.method === 'GET') ctx.waitUntil(cache.put(key, response.clone()));
      return response;
    } catch (error) {
      console.error(error);
      return json({ error: 'something broke here' }, 'no-store', 500);
    }
  },
  async scheduled(_controller, env) {
    const result = await syncNext(env.DB, env);
    if (result) console.log(JSON.stringify(result));
  },
} satisfies ExportedHandler<Env>;
