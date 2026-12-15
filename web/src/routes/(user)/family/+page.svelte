<script lang="ts">
  import FamilyMemberPanel from '#lib/components/family-tree/FamilyMemberPanel.svelte';
  import FamilyTreeCanvas from '#lib/components/family-tree/FamilyTreeCanvas.svelte';
  import FriendCircles from '#lib/components/family-tree/FriendCircles.svelte';
  import UserPageLayout from '#lib/components/layouts/UserPageLayout.svelte';
  import { authManager } from '#lib/managers/auth-manager.svelte.ts';
  import FamilyMemberModal, { type FamilyMemberFormResult } from '#lib/modals/FamilyMemberModal.svelte';
  import FamilyRelationModal from '#lib/modals/FamilyRelationModal.svelte';
  import FamilyTreeEditorModal from '#lib/modals/FamilyTreeEditorModal.svelte';
  import FriendCircleNameModal from '#lib/modals/FriendCircleNameModal.svelte';
  import PeoplePickerModal from '#lib/modals/PeoplePickerModal.svelte';
  import { createPreloadedQuery, executeMutation } from '#lib/queries/client.ts';
  import {
    claimFamilyTreeMutation,
    createFamilyTreeMemberMutation,
    createFamilyTreeMutation,
    createFamilyTreeRelationMutation,
    createFriendCircleMutation,
    deleteFamilyTreeMemberMutation,
    deleteFamilyTreeMutation,
    deleteFamilyTreeRelationMutation,
    deleteFriendCircleMutation,
    getFamilyTreeQuery,
    updateFamilyTreeMemberMutation,
    updateFamilyTreeOwnerMutation,
    updateFriendCircleMutation,
  } from '#lib/queries/family-tree.query.ts';
  import { FamilyGraph } from '#lib/utils/family-tree/family-graph.ts';
  import { resolveGender } from '#lib/utils/family-tree/gender.ts';
  import { KinshipCalculator, getKinshipLabel } from '#lib/utils/family-tree/kinship.ts';
  import { guessMemberForUser, loadMemberForUser, saveMemberForUser } from '#lib/utils/family-tree/me.ts';
  import {
    FamilyRelationType,
    FamilyRelative,
    type FamilyTreeMemberCreateDto,
    type FamilyTreeResponseDto,
    type FriendCircleResponseDto,
  } from '@immich/sdk';
  import { Alert, Button, ContextMenuButton, HStack, Icon, Text, modalManager, type MenuItems } from '@immich/ui';
  import {
    mdiAccountGroupOutline,
    mdiAccountKeyOutline,
    mdiAccountPlusOutline,
    mdiCheck,
    mdiDeleteOutline,
    mdiFamilyTree,
    mdiPencilOutline,
    mdiPlus,
  } from '@mdi/js';
  import { t, type Translations } from 'svelte-i18n';
  import { page } from '$app/state';
  import type { PageData } from './$types';

  type Props = {
    data: PageData;
  };

  const { data }: Props = $props();

  type View = 'tree' | 'friends';

  const query = createPreloadedQuery(getFamilyTreeQuery);
  const tree = $derived(query.data);

  let view = $state<View>(page.url.searchParams.get('view') === 'friends' ? 'friends' : 'tree');
  let selectedId = $state<string>();
  let hoveredId = $state<string>();
  let editMode = $state(false);
  let canvas = $state<FamilyTreeCanvas>();
  let busy = $state(false);

  const editing = $derived(!!tree?.canEdit && editMode);
  const members = $derived(tree?.members ?? []);
  let storedMeId = $state(loadMemberForUser(authManager.user.id));
  const meId = $derived.by(() => {
    if (storedMeId === '') {
      return undefined;
    }
    return storedMeId && members.some(({ id }) => id === storedMeId)
      ? storedMeId
      : guessMemberForUser(members, authManager.user.name);
  });
  const focusId = $derived(editing ? selectedId : (hoveredId ?? selectedId ?? meId));
  const relations = $derived(tree?.relations ?? []);
  const selected = $derived(members.find((member) => member.id === selectedId));
  const graph = $derived(new FamilyGraph(members, relations));
  const linkedPersonIds = $derived(members.map(({ personId }) => personId).filter((id): id is string => !!id));

  const labels = $derived.by(() => {
    const result: Record<string, string> = {};
    const fromId = focusId;
    if (!fromId || members.every(({ id }) => id !== fromId)) {
      return result;
    }

    const calculator = new KinshipCalculator(graph);
    const byId = new Map(members.map((member) => [member.id, member]));
    const genderOf = (id: string) => {
      const other = byId.get(id);
      return other ? resolveGender(other) : null;
    };
    for (const member of members) {
      if (member.id === fromId) {
        if (fromId === meId) {
          result[member.id] = $t('family_you');
        }
        continue;
      }

      const kinship = calculator.get(fromId, member.id);
      if (!kinship) {
        continue;
      }

      const label = getKinshipLabel(kinship, resolveGender(member), genderOf);
      result[member.id] = $t(label.key, { values: label.values });
    }
    return result;
  });

  const run = async <T,>(action: () => Promise<T>) => {
    busy = true;
    try {
      return await action();
    } finally {
      busy = false;
    }
  };

  const selectNewMember = (before: Set<string>, after?: FamilyTreeResponseDto | void) => {
    const created = after?.members.find(({ id }) => !before.has(id));
    if (created) {
      selectedId = created.id;
      setTimeout(() => canvas?.focusMember(created.id), 0);
    }
  };

  const toCreateDto = (result: FamilyMemberFormResult): FamilyTreeMemberCreateDto => ({
    personId: result.personId ?? undefined,
    name: result.name || undefined,
    gender: result.gender,
    birthDate: result.birthDate,
    deathDate: result.deathDate,
  });

  const createRelation = (fromMemberId: string, toMemberId: string, type: FamilyRelationType) =>
    executeMutation(createFamilyTreeRelationMutation, [
      { familyTreeRelationCreateDto: { fromMemberId, toMemberId, type } },
    ]);

  const startWithPerson = async () => {
    editMode = true;
    await handleAddPerson();
  };

  const handleCreateTree = async () => {
    await run(() => executeMutation(createFamilyTreeMutation, []));
    editMode = true;
  };

  const handleAddPerson = async () => {
    const result = await modalManager.show(FamilyMemberModal, {
      title: $t('family_add_person'),
      excludedPersonIds: linkedPersonIds,
    });
    if (!result) {
      return;
    }

    const before = new Set(members.map(({ id }) => id));
    const updated = await run(() =>
      executeMutation(createFamilyTreeMemberMutation, [{ familyTreeMemberCreateDto: toCreateDto(result) }]),
    );
    selectNewMember(before, updated);
  };

  const relativeTitles: Record<FamilyRelative, Translations> = {
    [FamilyRelative.Parent]: 'family_add_parent',
    [FamilyRelative.Child]: 'family_add_child',
    [FamilyRelative.Partner]: 'family_add_partner',
    [FamilyRelative.Sibling]: 'family_add_sibling',
  };

  const handleAddRelative = async (memberId: string, relative: FamilyRelative, preferredOtherParentId?: string) => {
    const member = members.find(({ id }) => id === memberId);
    if (!member) {
      return;
    }

    const parents = [...graph.parentsOf(member.id)];
    const partners = [...graph.partnersOf(member.id)];
    const isChild = relative === FamilyRelative.Child;

    selectedId = member.id;
    const result = await modalManager.show(FamilyMemberModal, {
      title: $t(relativeTitles[relative]),
      excludedPersonIds: linkedPersonIds,
      otherParents: isChild
        ? partners.map((id) => ({ id, name: members.find((other) => other.id === id)?.name ?? '' }))
        : [],
      otherParentId: isChild ? (preferredOtherParentId ?? partners[0]) : undefined,
    });
    if (!result) {
      return;
    }

    const before = new Set(members.map(({ id }) => id));
    const dto = toCreateDto(result);

    await run(async () => {
      if (relative === FamilyRelative.Sibling && parents.length > 0) {
        const updated = await executeMutation(createFamilyTreeMemberMutation, [
          {
            familyTreeMemberCreateDto: { ...dto, relativeOf: { memberId: parents[0], relative: FamilyRelative.Child } },
          },
        ]);
        const created = updated?.members.find(({ id }) => !before.has(id));
        if (created && parents[1]) {
          await createRelation(parents[1], created.id, FamilyRelationType.Parent);
        }
        selectNewMember(before, updated);
        return;
      }

      const updated = await executeMutation(createFamilyTreeMemberMutation, [
        { familyTreeMemberCreateDto: { ...dto, relativeOf: { memberId: member.id, relative } } },
      ]);
      const created = updated?.members.find(({ id }) => !before.has(id));

      if (created && isChild && result.otherParentId) {
        await createRelation(result.otherParentId, created.id, FamilyRelationType.Parent);
      }

      if (created && relative === FamilyRelative.Parent && parents.length === 1) {
        const otherParent = parents[0];
        if (graph.partnersOf(otherParent).size === 0) {
          await createRelation(otherParent, created.id, FamilyRelationType.Partner);
        }
      }

      selectNewMember(before, updated);
    });
  };

  const handleEdit = async () => {
    const member = selected;
    if (!member) {
      return;
    }

    const result = await modalManager.show(FamilyMemberModal, {
      title: $t('family_edit_member'),
      member,
      excludedPersonIds: linkedPersonIds.filter((id) => id !== member.personId),
    });
    if (!result) {
      return;
    }

    await run(() =>
      executeMutation(updateFamilyTreeMemberMutation, [
        {
          id: member.id,
          familyTreeMemberUpdateDto: {
            personId: result.personId,
            name: result.name,
            gender: result.gender,
            birthDate: result.birthDate,
            deathDate: result.deathDate,
          },
        },
      ]),
    );
  };

  const canTakeBirthDate = (
    member: { birthDate: string | null; deathDate: string | null },
    birthDate?: string | null,
  ) => !!birthDate && !member.birthDate && (!member.deathDate || birthDate <= member.deathDate);

  const handleLinkPerson = async () => {
    const member = selected;
    if (!member) {
      return;
    }

    const people = await modalManager.show(PeoplePickerModal, { excludedIds: linkedPersonIds });
    const person = people?.[0];
    if (!person) {
      return;
    }

    await run(() =>
      executeMutation(updateFamilyTreeMemberMutation, [
        {
          id: member.id,
          familyTreeMemberUpdateDto: {
            personId: person.id,
            ...(canTakeBirthDate(member, person.birthDate) && { birthDate: person.birthDate }),
          },
        },
      ]),
    );
  };

  const handleConnect = async () => {
    const member = selected;
    if (!member) {
      return;
    }

    const result = await modalManager.show(FamilyRelationModal, {
      member,
      candidates: members.filter(({ id }) => id !== member.id),
    });
    if (!result) {
      return;
    }

    const { otherId, relative } = result;
    await run(() => {
      switch (relative) {
        case FamilyRelative.Parent: {
          return createRelation(otherId, member.id, FamilyRelationType.Parent);
        }
        case FamilyRelative.Child: {
          return createRelation(member.id, otherId, FamilyRelationType.Parent);
        }
        case FamilyRelative.Partner: {
          return createRelation(otherId, member.id, FamilyRelationType.Partner);
        }
        case FamilyRelative.Sibling: {
          return createRelation(otherId, member.id, FamilyRelationType.Sibling);
        }
      }
    });
  };

  const handleRemoveMember = async () => {
    const member = selected;
    if (!member) {
      return;
    }

    const confirmed = await modalManager.showDialog({
      title: $t('family_remove_from_tree'),
      prompt: $t('family_remove_member_confirmation', { values: { name: member.name } }),
      confirmText: $t('remove'),
    });
    if (!confirmed) {
      return;
    }

    await run(() => executeMutation(deleteFamilyTreeMemberMutation, [{ id: member.id }]));
    selectedId = undefined;
  };

  const handleRemoveRelation = (id: string) => run(() => executeMutation(deleteFamilyTreeRelationMutation, [{ id }]));

  const handleChangeEditor = async () => {
    const userId = await modalManager.show(FamilyTreeEditorModal, {});
    if (userId) {
      await run(() => executeMutation(updateFamilyTreeOwnerMutation, [{ familyTreeOwnerUpdateDto: { userId } }]));
    }
  };

  const handleClaim = () => run(() => executeMutation(claimFamilyTreeMutation, []));

  const handleDeleteTree = async () => {
    const confirmed = await modalManager.showDialog({
      title: $t('family_tree_delete'),
      prompt: $t('family_tree_delete_confirmation'),
      confirmText: $t('delete'),
    });
    if (confirmed) {
      selectedId = undefined;
      await run(() => executeMutation(deleteFamilyTreeMutation, []));
    }
  };

  const handleCreateCircle = async () => {
    const name = await modalManager.show(FriendCircleNameModal, {});
    if (name) {
      await run(() => executeMutation(createFriendCircleMutation, [{ friendCircleCreateDto: { name } }]));
    }
  };

  const handleRenameCircle = async (circle: FriendCircleResponseDto) => {
    const name = await modalManager.show(FriendCircleNameModal, { name: circle.name });
    if (name && name !== circle.name) {
      await run(() =>
        executeMutation(updateFriendCircleMutation, [{ id: circle.id, friendCircleUpdateDto: { name } }]),
      );
    }
  };

  const handleDeleteCircle = async (circle: FriendCircleResponseDto) => {
    const confirmed = await modalManager.showDialog({
      title: $t('friend_circle_delete'),
      prompt: $t('friend_circle_delete_confirmation', { values: { name: circle.name } }),
      confirmText: $t('delete'),
    });
    if (confirmed) {
      await run(() => executeMutation(deleteFriendCircleMutation, [{ id: circle.id }]));
    }
  };

  const setCirclePeople = (circle: FriendCircleResponseDto, personIds: string[]) =>
    run(() => executeMutation(updateFriendCircleMutation, [{ id: circle.id, friendCircleUpdateDto: { personIds } }]));

  const handleAddCirclePeople = async (circle: FriendCircleResponseDto) => {
    const existing = circle.people.map(({ id }) => id);
    const people = await modalManager.show(PeoplePickerModal, { multiple: true, excludedIds: existing });
    if (people && people.length > 0) {
      await setCirclePeople(circle, [...existing, ...people.map(({ id }) => id)]);
    }
  };

  const handleRemoveCirclePerson = (circle: FriendCircleResponseDto, personId: string) =>
    setCirclePeople(
      circle,
      circle.people.map(({ id }) => id).filter((id) => id !== personId),
    );

  const treeMenuItems = $derived.by((): MenuItems => {
    if (!tree) {
      return [];
    }
    return [
      {
        title: $t('family_tree_change_editor'),
        icon: mdiAccountKeyOutline,
        onAction: handleChangeEditor,
        $if: () => tree.canEdit,
      },
      {
        title: $t('family_tree_delete'),
        icon: mdiDeleteOutline,
        color: 'danger',
        onAction: handleDeleteTree,
        $if: () => tree.canEdit,
      },
    ];
  });

  const handleSetMe = (memberId: string) => {
    saveMemberForUser(authManager.user.id, memberId);
    storedMeId = memberId;
  };

  const toggleEditMode = () => {
    editMode = !editMode;
    selectedId = undefined;
    hoveredId = undefined;
  };

  const views: { value: View; label: Translations; icon: string }[] = [
    { value: 'tree', label: 'family_tree', icon: mdiFamilyTree },
    { value: 'friends', label: 'friend_circles', icon: mdiAccountGroupOutline },
  ];
</script>

<UserPageLayout title={data.meta.title} scrollbar={view === 'friends'}>
  {#snippet buttons()}
    {#if tree}
      <HStack gap={1}>
        {#each views as option (option.value)}
          <Button
            size="small"
            shape="round"
            leadingIcon={option.icon}
            variant={view === option.value ? 'filled' : 'ghost'}
            color={view === option.value ? 'primary' : 'secondary'}
            onclick={() => (view = option.value)}
          >
            <Text class="hidden md:block">{$t(option.label)}</Text>
          </Button>
        {/each}

        {#if tree.canEdit}
          <Button
            size="small"
            shape="round"
            leadingIcon={editing ? mdiCheck : mdiPencilOutline}
            variant={editing ? 'filled' : 'outline'}
            color="primary"
            onclick={toggleEditMode}
          >
            <Text class="hidden md:block">{editing ? $t('family_tree_finish_editing') : $t('family_tree_edit')}</Text>
          </Button>
        {/if}

        {#if editing && view === 'tree'}
          <Button
            size="small"
            variant="ghost"
            leadingIcon={mdiAccountPlusOutline}
            disabled={busy}
            onclick={handleAddPerson}
          >
            <Text class="hidden md:block">{$t('family_add_person')}</Text>
          </Button>
        {/if}

        {#if editing}
          <ContextMenuButton translations={{ open_menu: $t('family_tree_options') }} items={treeMenuItems} />
        {/if}
      </HStack>
    {/if}
  {/snippet}

  {#if !tree}
    <div class="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <div class="rounded-full bg-primary/10 p-6 text-primary">
        <Icon icon={mdiFamilyTree} size="64" />
      </div>
      <Text size="giant" fontWeight="bold">{$t('family_tree_empty_title')}</Text>
      <Text color="muted" class="max-w-xl">{$t('family_tree_empty_description')}</Text>
      <Button leadingIcon={mdiPlus} loading={busy} disabled={busy} onclick={handleCreateTree}>
        {$t('family_tree_create')}
      </Button>
    </div>
  {:else}
    <div class="flex h-full flex-col">
      {#if !tree.canEdit}
        <div class="p-2">
          <Alert color="primary" size="small" title={$t('family_tree_view_only')}>
            <div class="flex flex-wrap items-center gap-3">
              <Text size="small">
                {tree.canClaim ? $t('family_tree_claim_description') : $t('family_tree_view_only_description')}
              </Text>
              {#if tree.canClaim}
                <Button size="small" disabled={busy} onclick={handleClaim}>{$t('family_tree_claim')}</Button>
              {/if}
            </div>
          </Alert>
        </div>
      {/if}

      {#if view === 'friends'}
        <FriendCircles
          circles={tree.circles}
          canEdit={editing}
          onCreate={handleCreateCircle}
          onRename={handleRenameCircle}
          onDelete={handleDeleteCircle}
          onAddPeople={handleAddCirclePeople}
          onRemovePerson={handleRemoveCirclePerson}
        />
      {:else if members.length === 0}
        <div class="flex grow flex-col items-center justify-center gap-4 p-6 text-center">
          <Text size="large" fontWeight="semi-bold">{$t('family_tree_no_members_title')}</Text>
          <Text color="muted" class="max-w-xl">{$t('family_tree_no_members_description')}</Text>
          {#if tree.canEdit}
            <Button leadingIcon={mdiAccountPlusOutline} disabled={busy} onclick={startWithPerson}>
              {$t('family_add_person')}
            </Button>
          {/if}
        </div>
      {:else}
        <div class="relative flex min-h-0 grow">
          <div class="min-w-0 grow">
            <FamilyTreeCanvas
              bind:this={canvas}
              {members}
              {relations}
              {selectedId}
              {meId}
              {labels}
              {editing}
              onSelect={(id) => (selectedId = id)}
              onHover={(id) => (hoveredId = id)}
              onAdd={handleAddRelative}
            />
          </div>

          {#if selected}
            <div class="absolute inset-0 z-10 sm:static sm:inset-auto">
              <FamilyMemberPanel
                member={selected}
                {members}
                {relations}
                canEdit={editing}
                isMe={selected.id === meId}
                onSetMe={(isMe) => handleSetMe(isMe ? (selected?.id ?? '') : '')}
                onSelect={(id) => {
                  selectedId = id;
                  canvas?.focusMember(id);
                }}
                onClose={() => (selectedId = undefined)}
                onEdit={handleEdit}
                onAddRelative={(relative) => handleAddRelative(selected?.id ?? '', relative)}
                onConnect={handleConnect}
                onLinkPerson={handleLinkPerson}
                onRemove={handleRemoveMember}
                onRemoveRelation={handleRemoveRelation}
              />
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</UserPageLayout>
