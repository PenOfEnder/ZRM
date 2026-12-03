import type { PageServerLoad } from './$types';
import { publicApi } from '$lib/server/public-api';
import type { Program } from '$lib/types';

export const load: PageServerLoad = async event => {
  try { return await publicApi<{ programs: Program[] }>(event, '/api/programs'); }
  catch { return { programs: [] }; }
};
