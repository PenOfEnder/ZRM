import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { publicApi } from '$lib/server/public-api';
import type { Post } from '$lib/types';

export const load: PageServerLoad = async event => {
  try { return await publicApi<{ post: Post }>(event, `/api/posts/${encodeURIComponent(event.params.slug)}`); }
  catch { error(404, 'Publicación no encontrada'); }
};
