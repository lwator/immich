<script lang="ts">
  import { getAssetMediaUrl } from '#lib/utils.ts';
  import { AssetMediaSize } from '@immich/sdk';
  import type { Snippet } from 'svelte';
  import { t } from 'svelte-i18n';

  type Props = {
    reverseAssetId: string;
    flipped: boolean;
    children: Snippet;
  };

  const { reverseAssetId, flipped, children }: Props = $props();

  const reverseUrl = $derived(getAssetMediaUrl({ id: reverseAssetId, size: AssetMediaSize.Preview }));
</script>

<div class="size-full" style:perspective="2400px">
  <div
    class="relative size-full transition-transform duration-700 ease-in-out motion-reduce:duration-0"
    style:transform-style="preserve-3d"
    style:transform={flipped ? 'rotateY(180deg)' : 'rotateY(0deg)'}
    data-testid="reverse-side-flipper"
  >
    <div class="absolute inset-0" style:backface-visibility="hidden" inert={flipped}>
      {@render children()}
    </div>
    <div
      class="absolute inset-0 flex items-center justify-center"
      style:backface-visibility="hidden"
      style:transform="rotateY(180deg)"
      inert={!flipped}
    >
      <img
        src={reverseUrl}
        alt={$t('reverse_side')}
        class="max-h-full max-w-full object-contain select-none"
        draggable="false"
      />
    </div>
  </div>
</div>
