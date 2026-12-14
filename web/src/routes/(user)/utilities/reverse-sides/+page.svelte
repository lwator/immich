<script lang="ts">
  import UserPageLayout from '#lib/components/layouts/UserPageLayout.svelte';
  import { createPreloadedQuery } from '#lib/queries/client.ts';
  import { getReverseSideCandidatesQuery, linkReverseSidesMutation } from '#lib/queries/reverse-side.query.ts';
  import { locale } from '#lib/stores/preferences.store.ts';
  import type { ReverseSideCandidateResponseDto, ReverseSidePairDto } from '@immich/sdk';
  import { Button, HStack, Text, modalManager, toastManager } from '@immich/ui';
  import { mdiCheckboxMultipleBlankOutline, mdiCheckboxMultipleMarkedOutline, mdiRotate3dVariant } from '@mdi/js';
  import { createMutation } from '@tanstack/svelte-query';
  import { t } from 'svelte-i18n';
  import { SvelteSet } from 'svelte/reactivity';
  import type { PageData } from './$types';
  import ReverseSidePairCard from './ReverseSidePairCard.svelte';

  type Props = {
    data: PageData;
  };

  const { data }: Props = $props();

  type Suffix = 'a' | 'b';

  const query = createPreloadedQuery(getReverseSideCandidatesQuery);
  const candidates = $derived(query.data);
  const link = createMutation(linkReverseSidesMutation);

  let obverseSuffix = $state<Suffix>('b');
  const invertedIds = new SvelteSet<string>();
  const selectedIds = new SvelteSet<string>();

  const getId = (candidate: ReverseSideCandidateResponseDto) => candidate.sideA.id;

  const isSideAFront = (candidate: ReverseSideCandidateResponseDto) =>
    (obverseSuffix === 'a') !== invertedIds.has(getId(candidate));

  const getSides = (candidate: ReverseSideCandidateResponseDto) =>
    isSideAFront(candidate)
      ? { front: candidate.sideA, back: candidate.sideB }
      : { front: candidate.sideB, back: candidate.sideA };

  const toPair = (candidate: ReverseSideCandidateResponseDto): ReverseSidePairDto => {
    const { front, back } = getSides(candidate);
    return { frontAssetId: front.id, backAssetId: back.id };
  };

  const toggleSet = (set: SvelteSet<string>, id: string) => {
    if (set.has(id)) {
      set.delete(id);
    } else {
      set.add(id);
    }
  };

  const allSelected = $derived(candidates.length > 0 && candidates.every((item) => selectedIds.has(getId(item))));

  const toggleSelectAll = () => {
    if (allSelected) {
      selectedIds.clear();
      return;
    }
    for (const candidate of candidates) {
      selectedIds.add(getId(candidate));
    }
  };

  const setObverseSuffix = (suffix: Suffix) => {
    obverseSuffix = suffix;
    invertedIds.clear();
  };

  const mergeBatchSize = 20;
  let progress = $state<{ done: number; total: number }>();
  const isMerging = $derived(!!progress);

  const merge = async (items: ReverseSideCandidateResponseDto[]) => {
    if (items.length === 0 || progress) {
      return;
    }

    const pairs = items.map((item) => ({ id: getId(item), pair: toPair(item) }));
    let merged = 0;
    let failed = 0;
    progress = { done: 0, total: pairs.length };

    try {
      for (let start = 0; start < pairs.length; start += mergeBatchSize) {
        const batch = pairs.slice(start, start + mergeBatchSize);
        const results = await link.mutateAsync([{ reverseSideLinkDto: { pairs: batch.map(({ pair }) => pair) } }]);
        merged += results.filter(({ success }) => success).length;
        failed += results.filter(({ success }) => !success).length;
        for (const { id } of batch) {
          selectedIds.delete(id);
          invertedIds.delete(id);
        }
        progress = { done: Math.min(start + batch.length, pairs.length), total: pairs.length };
      }
    } catch {
      failed += pairs.length - (progress?.done ?? 0);
    } finally {
      progress = undefined;
    }

    if (merged > 0) {
      toastManager.success($t('photo_sides_merged_count', { values: { count: merged } }));
    }
    if (failed > 0) {
      toastManager.warning($t('errors.photo_sides_merge_failed_count', { values: { count: failed } }));
    }
  };

  const handleMergeSelected = () => merge(candidates.filter((item) => selectedIds.has(getId(item))));

  const handleMergeAll = async () => {
    const isConfirmed = await modalManager.showDialog({
      title: $t('merge_all_photo_sides'),
      prompt: $t('merge_all_photo_sides_confirmation', {
        values: { count: candidates.length, suffix: `_${obverseSuffix}` },
      }),
      confirmText: $t('merge'),
      confirmColor: 'primary',
      icon: mdiRotate3dVariant,
    });

    if (isConfirmed) {
      await merge(candidates);
    }
  };

  const suffixOptions: Suffix[] = ['b', 'a'];
</script>

<UserPageLayout title={data.meta.title + ` (${candidates.length.toLocaleString($locale)})`} scrollbar={true}>
  {#snippet buttons()}
    <HStack gap={0}>
      <Button
        leadingIcon={allSelected ? mdiCheckboxMultipleBlankOutline : mdiCheckboxMultipleMarkedOutline}
        onclick={toggleSelectAll}
        disabled={candidates.length === 0 || isMerging}
        size="small"
        variant="ghost"
        color="secondary"
      >
        <Text class="hidden md:block">{allSelected ? $t('unselect_all') : $t('select_all')}</Text>
      </Button>
      <Button
        leadingIcon={mdiRotate3dVariant}
        onclick={handleMergeSelected}
        disabled={selectedIds.size === 0 || isMerging}
        size="small"
        variant="ghost"
        color="secondary"
      >
        <Text class="hidden md:block">
          {$t('merge_selected_photo_sides', { values: { count: selectedIds.size } })}
        </Text>
      </Button>
      <Button
        leadingIcon={mdiRotate3dVariant}
        onclick={handleMergeAll}
        disabled={candidates.length === 0 || isMerging}
        loading={isMerging}
        size="small"
        variant="ghost"
        color="primary"
      >
        <Text class="hidden md:block">{$t('merge_all_photo_sides')}</Text>
      </Button>
    </HStack>
  {/snippet}

  <div class="flex flex-col gap-4">
    <Text size="small" color="muted">{$t('merge_photo_sides_description')}</Text>

    {#if progress}
      <div class="flex flex-col gap-2" role="status" data-testid="merge-progress">
        <Text size="small" fontWeight="medium">
          {$t('merging_photo_sides_progress', { values: { done: progress.done, total: progress.total } })}
        </Text>
        <div class="h-2 w-full overflow-hidden rounded-full bg-subtle">
          <div
            class="h-full bg-primary transition-[width] duration-300"
            style:width="{(progress.done / progress.total) * 100}%"
          ></div>
        </div>
      </div>
    {/if}

    <fieldset class="flex flex-wrap items-center gap-2" disabled={isMerging}>
      <legend class="sr-only">{$t('obverse_side')}</legend>
      <Text size="small" fontWeight="medium">{$t('obverse_side')}:</Text>
      {#each suffixOptions as suffix (suffix)}
        <Button
          size="small"
          shape="round"
          variant={obverseSuffix === suffix ? 'filled' : 'outline'}
          color={obverseSuffix === suffix ? 'primary' : 'secondary'}
          onclick={() => setObverseSuffix(suffix)}
        >
          {$t('photo_side_suffix_is_obverse', { values: { suffix: `_${suffix}` } })}
        </Button>
      {/each}
    </fieldset>

    {#if candidates.length > 0}
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {#each candidates as candidate (getId(candidate))}
          {const { front, back } = $derived(getSides(candidate))}
          <ReverseSidePairCard
            id={getId(candidate)}
            baseName={candidate.baseName}
            {front}
            {back}
            selected={selectedIds.has(getId(candidate))}
            disabled={isMerging}
            onToggle={() => toggleSet(selectedIds, getId(candidate))}
            onInvert={() => toggleSet(invertedIds, getId(candidate))}
          />
        {/each}
      </div>
    {:else}
      <p class="flex place-content-center place-items-center py-16 text-center text-lg dark:text-white">
        {$t('no_photo_sides_to_merge')}
      </p>
    {/if}
  </div>
</UserPageLayout>
