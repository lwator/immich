<script lang="ts">
  import { assetViewerManager } from '#lib/managers/asset-viewer-manager.svelte.ts';
  import { swapReverseSideMutation, unlinkReverseSideMutation } from '#lib/queries/reverse-side.query.ts';
  import { getAssetMediaUrl } from '#lib/utils.ts';
  import { AssetMediaSize, type AssetResponseDto } from '@immich/sdk';
  import { Button, Text } from '@immich/ui';
  import { mdiCallSplit, mdiSwapHorizontal } from '@mdi/js';
  import { createMutation } from '@tanstack/svelte-query';
  import { t } from 'svelte-i18n';

  type Props = {
    asset: AssetResponseDto;
    reverseAssetId: string;
    isOwner: boolean;
  };

  const { asset, reverseAssetId, isOwner }: Props = $props();

  const swap = createMutation(swapReverseSideMutation);
  const separate = createMutation(unlinkReverseSideMutation);
  const isBusy = $derived(swap.isPending || separate.isPending);
</script>

<section class="px-6 pt-2 pb-4 dark:text-immich-dark-fg" data-testid="detail-panel-reverse-side">
  <div class="pb-3">
    <Text size="small" color="muted">{$t('reverse_side')}</Text>
  </div>

  <button
    type="button"
    class="block w-full overflow-hidden rounded-lg hover:opacity-90"
    title={assetViewerManager.isShowingReverseSide ? $t('show_obverse_side') : $t('show_reverse_side')}
    onclick={() => (assetViewerManager.isShowingReverseSide = !assetViewerManager.isShowingReverseSide)}
  >
    <img
      src={getAssetMediaUrl({
        id: assetViewerManager.isShowingReverseSide ? asset.id : reverseAssetId,
        size: AssetMediaSize.Thumbnail,
        cacheKey: assetViewerManager.isShowingReverseSide ? asset.thumbhash : undefined,
      })}
      alt={assetViewerManager.isShowingReverseSide ? $t('obverse_side') : $t('reverse_side')}
      class="max-h-40 w-full object-contain"
      draggable="false"
    />
  </button>

  {#if isOwner}
    <div class="flex flex-wrap gap-2 pt-3">
      <Button
        leadingIcon={mdiSwapHorizontal}
        size="small"
        variant="outline"
        disabled={isBusy}
        onclick={() => swap.mutate([{ id: asset.id }])}
      >
        {$t('swap_photo_sides')}
      </Button>
      <Button
        leadingIcon={mdiCallSplit}
        size="small"
        variant="outline"
        color="secondary"
        disabled={isBusy}
        onclick={() => separate.mutate([{ id: asset.id }])}
      >
        {$t('separate_photo_sides')}
      </Button>
    </div>
  {/if}
</section>
