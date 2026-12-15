<script lang="ts">
  import FamilyPersonAvatar from '#lib/components/family-tree/FamilyPersonAvatar.svelte';
  import SearchBar from '#lib/elements/SearchBar.svelte';
  import { normalizeSearchString } from '#lib/utils/string-utils.ts';
  import { FamilyRelative, type FamilyTreeMemberResponseDto } from '@immich/sdk';
  import { Field, FormModal, Select, Stack, Text } from '@immich/ui';
  import { mdiLinkVariant } from '@mdi/js';
  import { t } from 'svelte-i18n';

  type Props = {
    member: FamilyTreeMemberResponseDto;
    candidates: FamilyTreeMemberResponseDto[];
    onClose: (result?: { otherId: string; relative: FamilyRelative }) => void;
  };

  const { member, candidates, onClose }: Props = $props();

  let relative = $state<FamilyRelative>(FamilyRelative.Parent);
  let otherId = $state<string>();
  let searchName = $state('');

  const filtered = $derived(
    candidates.filter(
      (candidate) => !searchName || normalizeSearchString(candidate.name).includes(normalizeSearchString(searchName)),
    ),
  );

  const onSubmit = () => {
    if (otherId) {
      onClose({ otherId, relative });
    }
  };
</script>

<FormModal
  title={$t('family_connect_member')}
  icon={mdiLinkVariant}
  size="small"
  {onClose}
  {onSubmit}
  submitText={$t('family_connect')}
  disabled={!otherId}
>
  <Stack gap={4}>
    <Field label={$t('family_relation_type')}>
      <Select
        bind:value={relative}
        options={[
          { label: $t('family_is_parent_of', { values: { name: member.name } }), value: FamilyRelative.Parent },
          { label: $t('family_is_child_of', { values: { name: member.name } }), value: FamilyRelative.Child },
          { label: $t('family_is_partner_of', { values: { name: member.name } }), value: FamilyRelative.Partner },
          { label: $t('family_is_sibling_of', { values: { name: member.name } }), value: FamilyRelative.Sibling },
        ]}
      />
    </Field>

    <SearchBar bind:name={searchName} placeholder={$t('search_people')} showLoadingSpinner={false} />

    <div class="max-h-72 immich-scrollbar overflow-y-auto" role="radiogroup" aria-label={$t('family_members')}>
      {#if filtered.length === 0}
        <Text size="small" color="muted" class="py-6 text-center">{$t('no_people_found')}</Text>
      {/if}
      {#each filtered as candidate (candidate.id)}
        <button
          type="button"
          role="radio"
          aria-checked={otherId === candidate.id}
          class={[
            'flex w-full items-center gap-3 rounded-xl p-2 text-start hover:bg-subtle',
            { 'bg-primary/10 ring-2 ring-primary': otherId === candidate.id },
          ]}
          onclick={() => (otherId = candidate.id)}
        >
          <FamilyPersonAvatar
            personId={candidate.personId}
            hasThumbnail={candidate.hasThumbnail}
            name={candidate.name}
            size={40}
          />
          <Text>{candidate.name || $t('unnamed_person')}</Text>
        </button>
      {/each}
    </div>
  </Stack>
</FormModal>
