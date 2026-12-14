<script lang="ts">
  import { getAssetMediaUrl } from '#lib/utils.ts';
  import { AssetMediaSize, type AssetResponseDto } from '@immich/sdk';
  import { Checkbox, IconButton, Label, Text } from '@immich/ui';
  import { mdiSwapHorizontal } from '@mdi/js';
  import { t } from 'svelte-i18n';

  type Props = {
    id: string;
    baseName: string;
    front: AssetResponseDto;
    back: AssetResponseDto;
    selected: boolean;
    disabled: boolean;
    onToggle: () => void;
    onInvert: () => void;
  };

  const { id, baseName, front, back, selected, disabled, onToggle, onInvert }: Props = $props();

  const sides = $derived([
    { asset: front, label: $t('obverse_side') },
    { asset: back, label: $t('reverse_side') },
  ]);
</script>

<div
  class={[
    'flex flex-col gap-3 rounded-2xl border p-3 dark:border-immich-dark-gray',
    selected && 'border-primary bg-primary/5 dark:border-primary',
  ]}
  data-testid="reverse-side-pair"
>
  <div class="flex items-center gap-2">
    <Checkbox id="reverse-side-pair-{id}" size="tiny" checked={selected} {disabled} onCheckedChange={onToggle} />
    <Label for="reverse-side-pair-{id}" label={baseName} class="grow truncate font-mono text-sm" />
    <IconButton
      icon={mdiSwapHorizontal}
      size="small"
      shape="round"
      variant="ghost"
      color="secondary"
      {disabled}
      aria-label={$t('swap_photo_sides')}
      title={$t('swap_photo_sides')}
      onclick={onInvert}
    />
  </div>

  <div class="grid grid-cols-2 gap-2">
    {#each sides as side (side.asset.id)}
      <figure class="flex flex-col gap-1">
        <button type="button" class="aspect-square overflow-hidden rounded-lg bg-subtle" {disabled} onclick={onToggle}>
          <img
            src={getAssetMediaUrl({
              id: side.asset.id,
              size: AssetMediaSize.Thumbnail,
              cacheKey: side.asset.thumbhash,
            })}
            alt={side.asset.originalFileName}
            class="size-full object-contain"
            draggable="false"
          />
        </button>
        <figcaption class="flex flex-col">
          <Text size="tiny" fontWeight="bold">{side.label}</Text>
          <Text size="tiny" color="muted" class="truncate">
            {side.asset.originalFileName}
          </Text>
        </figcaption>
      </figure>
    {/each}
  </div>
</div>
