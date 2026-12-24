const UA = 'Mozilla/5.0 (compatible; personal-feed/1.0)';

/** One polite request: no retry here, the next visit is the retry. */
export async function get(url: string, token?: string): Promise<Response> {
  const headers: Record<string, string> = { 'User-Agent': UA };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  return res;
}

export const getJson = async <T>(url: string, token?: string) => (await get(url, token)).json() as Promise<T>;
