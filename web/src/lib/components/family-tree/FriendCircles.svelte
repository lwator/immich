<script lang="ts">
  import FamilyPersonAvatar from '#lib/components/family-tree/FamilyPersonAvatar.svelte';
  import { Route } from '#lib/route.ts';
  import type { FriendCircleResponseDto } from '@immich/sdk';
  import { Button, Card, CardBody, ContextMenuButton, Icon, IconButton, Text, type MenuItems } from '@immich/ui';
  import {
    mdiAccountGroupOutline,
    mdiAccountPlusOutline,
    mdiClose,
    mdiDeleteOutline,
    mdiPencilOutline,
    mdiPlus,
  } from '@mdi/js';
  import { t } from 'svelte-i18n';

  type Props = {
    circles: FriendCircleResponseDto[];
    canEdit: boolean;
    onCreate: () => void;
    onRename: (circle: FriendCircleResponseDto) => void;
    onDelete: (circle: FriendCircleResponseDto) => void;
    onAddPeople: (circle: FriendCircleResponseDto) => void;
    onRemovePerson: (circle: FriendCircleResponseDto, personId: string) => void;
  };

  const { circles, canEdit, onCreate, onRename, onDelete, onAddPeople, onRemovePerson }: Props = $props();

  const getMenuItems = (circle: FriendCircleResponseDto): MenuItems => [
    { title: $t('friend_circle_add_people'), icon: mdiAccountPlusOutline, onAction: () => onAddPeople(circle) },
    { title: $t('friend_circle_rename'), icon: mdiPencilOutline, onAction: () => onRename(circle) },
    { title: $t('friend_circle_delete'), icon: mdiDeleteOutline, color: 'danger', onAction: () => onDelete(circle) },
  ];
</script>

<div class="flex flex-col gap-6 p-4 md:p-6">
  {#if circles.length === 0}
    <div class="flex flex-col items-center gap-4 py-16 text-center">
      <Icon icon={mdiAccountGroupOutline} size="64" class="text-gray-400" />
      <Text size="large" fontWeight="semi-bold">{$t('friend_circles_empty_title')}</Text>
      <Text color="muted" class="max-w-md">{$t('friend_circles_empty_description')}</Text>
      {#if canEdit}
        <Button leadingIcon={mdiPlus} onclick={onCreate}>{$t('friend_circle_create')}</Button>
      {/if}
    </div>
  {:else}
    {#if canEdit}
      <div>
        <Button size="small" leadingIcon={mdiPlus} onclick={onCreate}>{$t('friend_circle_create')}</Button>
      </div>
    {/if}

    <div class="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      {#each circles as circle (circle.id)}
        <Card>
          <CardBody>
            <div class="flex items-center gap-2">
              <div class="grow">
                <Text size="large" fontWeight="semi-bold">{circle.name}</Text>
                <Text size="small" color="muted">
                  {$t('people_count', { values: { count: circle.people.length } })}
                </Text>
              </div>
              {#if canEdit}
                <ContextMenuButton
                  translations={{ open_menu: $t('friend_circle_options') }}
                  items={getMenuItems(circle)}
                />
              {/if}
            </div>

            {#if circle.people.length === 0}
              <div class="flex flex-col items-start gap-2 py-4">
                <Text size="small" color="muted">{$t('friend_circle_no_people')}</Text>
                {#if canEdit}
                  <Button
                    size="small"
                    variant="outline"
                    leadingIcon={mdiAccountPlusOutline}
                    onclick={() => onAddPeople(circle)}
                  >
                    {$t('friend_circle_add_people')}
                  </Button>
                {/if}
              </div>
            {:else}
              <ul class="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
                {#each circle.people as person (person.id)}
                  <li class="group relative">
                    <a
                      href={Route.viewPerson({ id: person.id }, { previousRoute: Route.family({ view: 'friends' }) })}
                      class="flex flex-col items-center gap-1 rounded-xl p-2 text-center hover:bg-subtle"
                    >
                      <FamilyPersonAvatar
                        personId={person.id}
                        hasThumbnail={person.hasThumbnail}
                        name={person.name}
                        size={64}
                      />
                      <span class="line-clamp-2 text-xs">{person.name || $t('unnamed_person')}</span>
                    </a>
                    {#if canEdit}
                      <IconButton
                        icon={mdiClose}
                        size="tiny"
                        shape="round"
                        color="secondary"
                        variant="filled"
                        class="absolute inset-e-1 top-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        aria-label={$t('friend_circle_remove_person', { values: { name: person.name } })}
                        onclick={() => onRemovePerson(circle, person.id)}
                      />
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </CardBody>
        </Card>
      {/each}
    </div>
  {/if}
</div>
