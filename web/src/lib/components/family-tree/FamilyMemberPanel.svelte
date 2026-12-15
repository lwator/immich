<script lang="ts">
  import FamilyPersonAvatar from '#lib/components/family-tree/FamilyPersonAvatar.svelte';
  import { Route } from '#lib/route.ts';
  import { locale } from '#lib/stores/preferences.store.ts';
  import {
    FamilyRelationType,
    FamilyRelative,
    type FamilyTreeMemberResponseDto,
    type FamilyTreeRelationResponseDto,
  } from '@immich/sdk';
  import { Button, Icon, IconButton, Link, Stack, Text } from '@immich/ui';
  import {
    mdiAccountArrowDownOutline,
    mdiAccountArrowUpOutline,
    mdiAccountHeartOutline,
    mdiAccountMultipleOutline,
    mdiAccountStarOutline,
    mdiClose,
    mdiDeleteOutline,
    mdiImageMultipleOutline,
    mdiImageSearchOutline,
    mdiLinkVariant,
    mdiPencilOutline,
  } from '@mdi/js';
  import { DateTime } from 'luxon';
  import { t } from 'svelte-i18n';

  type Props = {
    member: FamilyTreeMemberResponseDto;
    members: FamilyTreeMemberResponseDto[];
    relations: FamilyTreeRelationResponseDto[];
    canEdit: boolean;
    isMe: boolean;
    onSetMe: (isMe: boolean) => void;
    onSelect: (id: string) => void;
    onClose: () => void;
    onEdit: () => void;
    onAddRelative: (relative: FamilyRelative) => void;
    onConnect: () => void;
    onLinkPerson: () => void;
    onRemove: () => void;
    onRemoveRelation: (relationId: string) => void;
  };

  const {
    member,
    members,
    relations,
    canEdit,
    isMe,
    onSetMe,
    onSelect,
    onClose,
    onEdit,
    onAddRelative,
    onConnect,
    onLinkPerson,
    onRemove,
    onRemoveRelation,
  }: Props = $props();

  type Related = { member: FamilyTreeMemberResponseDto; relationId?: string };

  const byId = $derived(new Map(members.map((item) => [item.id, item])));

  const related = $derived.by(() => {
    const parents: Related[] = [];
    const children: Related[] = [];
    const partners: Related[] = [];
    const siblings: Record<string, Related> = {};

    for (const relation of relations) {
      const isFrom = relation.fromMemberId === member.id;
      const isTo = relation.toMemberId === member.id;
      if (!isFrom && !isTo) {
        continue;
      }

      const other = byId.get(isFrom ? relation.toMemberId : relation.fromMemberId);
      if (!other) {
        continue;
      }

      const item = { member: other, relationId: relation.id };
      switch (relation.type) {
        case FamilyRelationType.Parent: {
          (isTo ? parents : children).push(item);
          break;
        }
        case FamilyRelationType.Partner: {
          partners.push(item);
          break;
        }
        case FamilyRelationType.Sibling: {
          siblings[other.id] = item;
          break;
        }
      }
    }

    const parentIds = new Set(parents.map((parent) => parent.member.id));
    for (const relation of relations) {
      if (
        !(relation.type === FamilyRelationType.Parent && parentIds.has(relation.fromMemberId)) ||
        relation.toMemberId === member.id ||
        siblings[relation.toMemberId] !== undefined
      ) {
        continue;
      }

      const sibling = byId.get(relation.toMemberId);
      if (sibling) {
        siblings[sibling.id] = { member: sibling };
      }
    }

    return { parents, partners, children, siblings: Object.values(siblings) };
  });

  const groups = $derived([
    { title: $t('family_parents'), items: related.parents },
    { title: $t('family_partners'), items: related.partners },
    { title: $t('family_siblings'), items: related.siblings },
    { title: $t('family_children'), items: related.children },
  ]);

  const formatDate = (date: string | null) =>
    date ? DateTime.fromISO(date).setLocale($locale).toLocaleString(DateTime.DATE_MED) : undefined;

  const birthDate = $derived(formatDate(member.birthDate));
  const deathDate = $derived(formatDate(member.deathDate));
</script>

<aside
  class="flex size-full immich-scrollbar flex-col gap-6 overflow-y-auto border-s border-gray-200 bg-light p-6 sm:w-96 dark:border-gray-800"
  aria-label={member.name}
>
  <div class="flex justify-end">
    <IconButton
      icon={mdiClose}
      aria-label={$t('close')}
      shape="round"
      variant="ghost"
      color="secondary"
      onclick={onClose}
    />
  </div>

  <Stack gap={2} class="items-center text-center">
    <FamilyPersonAvatar personId={member.personId} hasThumbnail={member.hasThumbnail} name={member.name} size={128} />
    <Text size="large" fontWeight="semi-bold">{member.name || $t('unnamed_person')}</Text>
    {#if birthDate}
      <Text size="small" color="muted">{$t('family_born_on', { values: { date: birthDate } })}</Text>
    {/if}
    {#if deathDate}
      <Text size="small" color="muted">{$t('family_died_on', { values: { date: deathDate } })}</Text>
    {/if}
    {#if member.personId}
      <Link href={Route.viewPerson({ id: member.personId }, { previousRoute: Route.family() })} class="mt-1">
        <span class="inline-flex items-center gap-1 text-sm">
          <Icon icon={mdiImageMultipleOutline} size="16" />
          {$t('family_show_photos')}
        </span>
      </Link>
    {/if}
    <Button
      size="small"
      variant={isMe ? 'filled' : 'ghost'}
      color={isMe ? 'primary' : 'secondary'}
      leadingIcon={mdiAccountStarOutline}
      class="mt-1"
      onclick={() => onSetMe(!isMe)}
    >
      {isMe ? $t('family_this_is_me') : $t('family_set_as_me')}
    </Button>
  </Stack>

  {#if canEdit && !member.personId}
    <div
      class="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-300 p-4 text-center dark:border-gray-700"
    >
      <Text size="small" color="muted">{$t('family_member_not_linked')}</Text>
      <Button size="small" leadingIcon={mdiImageSearchOutline} onclick={onLinkPerson}>
        {$t('family_member_link_person')}
      </Button>
    </div>
  {/if}

  {#if canEdit}
    <div class="grid grid-cols-2 gap-2">
      <Button size="small" variant="outline" leadingIcon={mdiPencilOutline} onclick={onEdit}>{$t('edit')}</Button>
      <Button size="small" variant="outline" leadingIcon={mdiLinkVariant} onclick={onConnect}>
        {$t('family_connect')}
      </Button>
      <Button
        size="small"
        variant="outline"
        leadingIcon={mdiAccountArrowUpOutline}
        disabled={related.parents.length >= 2}
        onclick={() => onAddRelative(FamilyRelative.Parent)}
      >
        {$t('family_add_parent')}
      </Button>
      <Button
        size="small"
        variant="outline"
        leadingIcon={mdiAccountHeartOutline}
        onclick={() => onAddRelative(FamilyRelative.Partner)}
      >
        {$t('family_add_partner')}
      </Button>
      <Button
        size="small"
        variant="outline"
        leadingIcon={mdiAccountMultipleOutline}
        onclick={() => onAddRelative(FamilyRelative.Sibling)}
      >
        {$t('family_add_sibling')}
      </Button>
      <Button
        size="small"
        variant="outline"
        leadingIcon={mdiAccountArrowDownOutline}
        onclick={() => onAddRelative(FamilyRelative.Child)}
      >
        {$t('family_add_child')}
      </Button>
    </div>
  {/if}

  {#each groups as group (group.title)}
    {#if group.items.length > 0}
      <section class="flex flex-col gap-1">
        <Text size="small" fontWeight="semi-bold" color="muted">{group.title}</Text>
        {#each group.items as item (item.member.id)}
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="flex grow items-center gap-3 rounded-xl p-2 text-start hover:bg-subtle"
              onclick={() => onSelect(item.member.id)}
            >
              <FamilyPersonAvatar
                personId={item.member.personId}
                hasThumbnail={item.member.hasThumbnail}
                name={item.member.name}
                size={36}
              />
              <Text size="small">{item.member.name || $t('unnamed_person')}</Text>
            </button>
            {#if canEdit && item.relationId}
              {@render removeRelation(item.relationId, item.member.name)}
            {/if}
          </div>
        {/each}
      </section>
    {/if}
  {/each}

  {#if canEdit}
    <div class="mt-auto pt-4">
      <Button size="small" variant="ghost" color="danger" leadingIcon={mdiDeleteOutline} onclick={onRemove}>
        {$t('family_remove_from_tree')}
      </Button>
    </div>
  {/if}
</aside>

{#snippet removeRelation(relationId: string, name: string)}
  <IconButton
    icon={mdiClose}
    size="small"
    shape="round"
    variant="ghost"
    color="secondary"
    aria-label={$t('family_remove_relation', { values: { name } })}
    title={$t('family_remove_relation', { values: { name } })}
    onclick={() => onRemoveRelation(relationId)}
  />
{/snippet}
