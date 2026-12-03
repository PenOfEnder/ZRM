import { redirect } from '@sveltejs/kit';
export const load = ({ params }: { params: { id: string } }) => {
  throw redirect(307, `/app/gradebook/${params.id}`);
};
