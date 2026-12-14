import { queryClient } from '#lib/queries/client.ts';
import { getReverseSideCandidatesQuery } from '#lib/queries/reverse-side.query.ts';
import { authenticate } from '#lib/utils/auth.ts';
import { getFormatter } from '#lib/utils/i18n.ts';
import type { PageLoad } from './$types';

export const load = (async ({ url }) => {
  await authenticate(url);
  await queryClient.query({ ...getReverseSideCandidatesQuery(), staleTime: 0 });
  const $t = await getFormatter();

  return {
    meta: {
      title: $t('merge_photo_sides'),
    },
  };
}) satisfies PageLoad;
