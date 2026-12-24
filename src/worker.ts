import { month, overview } from './store.ts';
import { syncNext } from './sync.ts';
import type { Secrets } from './types.ts';

interface Env extends Secrets { DB: D1Database }

const json = (data: unknown, cache: string, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' } });

const SHORT = 'public, max-age=60, stale-while-revalidate=600';
const FOREVER = 'public, max-age=31536000, immutable';

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'method not allowed' }, 'no-store', 405);
  if (url.pathname === '/api/overview') return json(await overview(env.DB), SHORT);

  const name = /^\/api\/month\/(\d{4}-(?:0[1-9]|1[0-2]))$/.exec(url.pathname)?.[1];
  if (name) {
    const entries = await month(env.DB, name);
    // Only the address with the current version may be kept for good.
    const { version } = (await env.DB
      .prepare("SELECT MAX(updated) AS version FROM entries WHERE day >= ?1 || '-01' AND day <= ?1 || '-31'")
      .bind(name)
      .first<{ version: number | null }>())!;
    return json(entries, version !== null && url.searchParams.get('v') === String(version) ? FOREVER : SHORT);
  }
  return json({ error: 'not found' }, SHORT, 404);
}

export default {
  async fetch(request, env, ctx) {
    const cache = (caches as unknown as { default: Cache }).default;
    const cacheable = request.method === 'GET';
    const hit = cacheable && (await cache.match(request));
    if (hit) return hit;
    try {
      const response = await route(request, env);
      if (cacheable && response.ok) ctx.waitUntil(cache.put(request, response.clone()));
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
