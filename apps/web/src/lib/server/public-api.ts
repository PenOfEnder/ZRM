import type { RequestEvent } from '@sveltejs/kit';

export async function publicApi<T>(event: Pick<RequestEvent, 'fetch' | 'request'>, path: string): Promise<T> {
  const base = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
  const response = await event.fetch(`${base}${path}`, {
    headers: { cookie: event.request.headers.get('cookie') ?? '' }
  });
  if (!response.ok) throw new Error(`La API pública respondió ${response.status}`);
  return response.json() as Promise<T>;
}
