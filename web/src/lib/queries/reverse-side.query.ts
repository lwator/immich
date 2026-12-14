import { eventManager } from '#lib/managers/event-manager.svelte.ts';
import { asMutation, queryClient } from '#lib/queries/client.ts';
import { getReverseSideCandidates, linkReverseSides, swapReverseSide, unlinkReverseSide } from '@immich/sdk';
import { queryOptions } from '@tanstack/svelte-query';

export const reverseSideQueryKey = ['reverse-sides'] as const;

export const getReverseSideCandidatesQuery = () =>
  queryOptions({
    queryKey: [...reverseSideQueryKey, 'candidates'],
    queryFn: ({ signal }) => getReverseSideCandidates({ signal }),
  });

export const linkReverseSidesMutation = () =>
  asMutation(linkReverseSides, {
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reverseSideQueryKey }),
    meta: { error: { toast: 'errors.unable_to_merge_photo_sides' } },
  });

export const swapReverseSideMutation = () =>
  asMutation(swapReverseSide, {
    onSuccess: (asset, [{ id }]) => eventManager.emit('AssetReverseSideSwap', { previousId: id, asset }),
    meta: { success: { toast: 'photo_sides_swapped' }, error: { toast: 'errors.unable_to_swap_photo_sides' } },
  });

export const unlinkReverseSideMutation = () =>
  asMutation(unlinkReverseSide, {
    onSuccess: (asset) => {
      eventManager.emit('AssetUpdate', asset);
      return queryClient.invalidateQueries({ queryKey: reverseSideQueryKey });
    },
    meta: { success: { toast: 'photo_sides_separated' }, error: { toast: 'errors.unable_to_separate_photo_sides' } },
  });
