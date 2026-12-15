<script lang="ts">
  import { getFamilyTreePersonThumbnailUrl } from '#lib/utils.ts';
  import type { ClassValue } from 'svelte/elements';

  type Props = {
    personId?: string | null;
    hasThumbnail: boolean;
    name: string;
    size?: number;
    class?: ClassValue;
  };

  const { personId, hasThumbnail, name, size = 80, class: className }: Props = $props();

  let failed = $state(false);

  const initials = $derived(
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join(''),
  );
</script>

<div
  class={[
    'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-subtle font-medium text-gray-500 select-none dark:text-gray-300',
    className,
  ]}
  style:width="{size}px"
  style:height="{size}px"
  style:font-size="{Math.round(size * 0.34)}px"
>
  {#if personId && hasThumbnail && !failed}
    <img
      src={getFamilyTreePersonThumbnailUrl(personId)}
      alt={name}
      class="size-full object-cover"
      draggable="false"
      loading="lazy"
      onerror={() => (failed = true)}
    />
  {:else}
    <span aria-hidden="true">{initials || '?'}</span>
  {/if}
</div>
