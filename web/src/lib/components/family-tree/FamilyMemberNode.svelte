<script lang="ts">
  import FamilyPersonAvatar from '#lib/components/family-tree/FamilyPersonAvatar.svelte';
  import FamilyTreeHandle from '#lib/components/family-tree/FamilyTreeHandle.svelte';
  import { Route } from '#lib/route.ts';
  import { AVATAR_CENTER_Y, NODE_HEIGHT, NODE_WIDTH } from '#lib/utils/family-tree/layout.ts';
  import { FamilyRelative, type FamilyTreeMemberResponseDto } from '@immich/sdk';
  import { mdiAccountArrowDownOutline, mdiAccountArrowUpOutline, mdiAccountHeartOutline } from '@mdi/js';
  import { t } from 'svelte-i18n';

  type Props = {
    member: FamilyTreeMemberResponseDto;
    x: number;
    y: number;
    selected: boolean;
    isMe: boolean;
    label?: string;
    editing: boolean;
    canAddParent: boolean;
    onSelect: (id: string) => void;
    onHover: (id?: string) => void;
    onAdd: (id: string, relative: FamilyRelative) => void;
  };

  const { member, x, y, selected, isMe, label, editing, canAddParent, onSelect, onHover, onAdd }: Props = $props();

  const year = (date: string | null) => date?.slice(0, 4);
  const birthYear = $derived(year(member.birthDate));
  const deathYear = $derived(year(member.deathDate));
  const displayName = $derived(member.name || $t('unnamed_person'));
  const photosHref = $derived(
    !editing && member.personId
      ? Route.viewPerson({ id: member.personId }, { previousRoute: Route.family() })
      : undefined,
  );

  const nodeClass = $derived([
    'flex size-full flex-col items-center rounded-2xl px-2 pt-3 text-center transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/50',
    selected && 'bg-primary/10 ring-2 ring-primary',
    !selected && isMe && 'bg-primary/5 ring-2 ring-primary/40 hover:bg-primary/10',
    !selected && !isMe && 'hover:bg-subtle',
  ]);
</script>

<div
  class="group/node absolute"
  style:left="{x}px"
  style:top="{y}px"
  style:width="{NODE_WIDTH}px"
  style:height="{NODE_HEIGHT}px"
  role="presentation"
  onpointerenter={() => onHover(member.id)}
  onpointerleave={() => onHover()}
  onfocusin={() => onHover(member.id)}
  onfocusout={() => onHover()}
>
  {#if photosHref}
    <a
      href={photosHref}
      draggable="false"
      class={nodeClass}
      data-member-id={member.id}
      title={$t('family_show_photos_of', { values: { name: displayName } })}
      onpointerdown={(event) => event.stopPropagation()}
      onclick={(event) => event.stopPropagation()}
    >
      {@render content()}
    </a>
  {:else}
    <button
      type="button"
      class={nodeClass}
      data-member-id={member.id}
      aria-pressed={selected}
      onclick={(event) => {
        event.stopPropagation();
        onSelect(member.id);
      }}
      onpointerdown={(event) => event.stopPropagation()}
    >
      {@render content()}
    </button>
  {/if}

  {#if label}
    <span
      class={[
        'pointer-events-none absolute -top-3 left-1/2 max-w-full -translate-x-1/2 truncate rounded-full bg-primary px-2 py-0.5 text-sm font-medium text-light shadow-sm transition-opacity',
        { 'group-hover/node:opacity-0': editing },
      ]}
    >
      {label}
    </span>
  {/if}

  {#if editing}
    {#if canAddParent}
      <FamilyTreeHandle
        x={NODE_WIDTH / 2}
        y={0}
        visible={selected}
        icon={mdiAccountArrowUpOutline}
        label={$t('family_add_parent_of', { values: { name: displayName } })}
        onclick={() => onAdd(member.id, FamilyRelative.Parent)}
      />
    {/if}
    <FamilyTreeHandle
      x={NODE_WIDTH}
      y={AVATAR_CENTER_Y}
      visible={selected}
      icon={mdiAccountHeartOutline}
      label={$t('family_add_partner_of', { values: { name: displayName } })}
      onclick={() => onAdd(member.id, FamilyRelative.Partner)}
    />
    <FamilyTreeHandle
      x={NODE_WIDTH / 2}
      y={NODE_HEIGHT}
      visible={selected}
      icon={mdiAccountArrowDownOutline}
      label={$t('family_add_child_of', { values: { name: displayName } })}
      onclick={() => onAdd(member.id, FamilyRelative.Child)}
    />
  {/if}
</div>

{#snippet content()}
  <FamilyPersonAvatar
    personId={member.personId}
    hasThumbnail={member.hasThumbnail}
    name={member.name}
    size={88}
    class={['shadow-md ring-4 ring-light transition-transform group-hover/node:scale-105', { grayscale: !!deathYear }]}
  />

  <span class="mt-2 line-clamp-2 text-base/tight font-semibold">{displayName}</span>

  {#if birthYear || deathYear}
    <span class="mt-0.5 text-sm text-gray-500 tabular-nums dark:text-gray-400">
      {#if birthYear && deathYear}
        {birthYear} – {deathYear}
      {:else if birthYear}
        * {birthYear}
      {:else}
        † {deathYear}
      {/if}
    </span>
  {/if}
{/snippet}
