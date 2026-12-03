import type { PageServerLoad } from './$types';
import { publicApi } from '$lib/server/public-api';
import type { Post } from '$lib/types';

export const load: PageServerLoad = async event => {
  try {
    const [postResult, categoryResult] = await Promise.all([
      publicApi<{ posts: Post[] }>(event, '/api/posts'),
      publicApi<{ categories: { id: string; name: string; slug: string }[] }>(event, '/api/categories')
    ]);
    return { posts: postResult.posts, categories: categoryResult.categories };
  } catch { return { posts: [], categories: [] }; }
};
