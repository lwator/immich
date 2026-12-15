<script lang="ts" module>
  import type { FamilyMemberGender as Gender } from '@immich/sdk';

  export type FamilyMemberFormResult = {
    personId: string | null;
    name: string;
    gender: Gender | null;
    birthDate: string | null;
    deathDate: string | null;
    otherParentId: string | null;
  };
</script>

<script lang="ts">
  import ImageThumbnail from '#lib/components/assets/thumbnail/ImageThumbnail.svelte';
  import FamilyPersonAvatar from '#lib/components/family-tree/FamilyPersonAvatar.svelte';
  import SearchBar from '#lib/elements/SearchBar.svelte';
  import { getPeopleThumbnailUrl } from '#lib/utils.ts';
  import { handleError } from '#lib/utils/handle-error.ts';
  import { normalizeSearchString } from '#lib/utils/string-utils.ts';
  import {
    FamilyMemberGender,
    getAllPeople,
    type FamilyTreeMemberResponseDto,
    type PersonResponseDto,
  } from '@immich/sdk';
  import {
    Button,
    DatePicker,
    Field,
    FormModal,
    HStack,
    HelperText,
    Input,
    LoadingSpinner,
    Select,
    Stack,
    Text,
  } from '@immich/ui';
  import { mdiAccountPlusOutline, mdiLinkVariantOff, mdiPencilOutline } from '@mdi/js';
  import { DateTime } from 'luxon';
  import { t } from 'svelte-i18n';

  type Props = {
    title: string;
    member?: FamilyTreeMemberResponseDto;
    excludedPersonIds?: string[];
    otherParents?: { id: string; name: string }[];
    otherParentId?: string;
    onClose: (result?: FamilyMemberFormResult) => void;
  };

  const {
    title,
    member,
    excludedPersonIds = [],
    otherParents = [],
    otherParentId: initialOtherParentId,
    onClose,
  }: Props = $props();

  const NO_PARENT = 'none';

  type LinkedPerson = { id: string; name: string; thumbnailUrl?: string };

  let linkedPerson = $state<LinkedPerson | null>(
    member?.personId ? { id: member.personId, name: member.customName ? '' : member.name } : null,
  );
  let name = $state(member?.customName ?? '');
  let gender = $state<FamilyMemberGender | 'unknown'>(member?.gender ?? 'unknown');
  let birthDate = $state(member?.birthDate ?? null);
  let deathDate = $state(member?.deathDate ?? null);
  let otherParentId = $state(initialOtherParentId ?? NO_PARENT);

  let choosingPerson = $state(false);
  let people = $state<PersonResponseDto[]>();
  let searchName = $state('');

  const filteredPeople = $derived(
    (people ?? [])
      .filter((person) => person.id === linkedPerson?.id || !excludedPersonIds.includes(person.id))
      .filter(
        (person) => !searchName || normalizeSearchString(person.name).includes(normalizeSearchString(searchName)),
      ),
  );

  const isValid = $derived(!!linkedPerson || name.trim().length > 0);

  const toDate = (value: string | null) => (value ? DateTime.fromISO(value) : undefined);
  const fromDate = (value: DateTime | undefined) => value?.toISODate() ?? null;

  const openPeople = async () => {
    choosingPerson = true;
    if (people) {
      return;
    }

    try {
      const result = await getAllPeople({ withHidden: false });
      people = result.people;
    } catch (error) {
      handleError(error, $t('get_people_error'));
      choosingPerson = false;
    }
  };

  const selectPerson = (person: PersonResponseDto) => {
    linkedPerson = { id: person.id, name: person.name, thumbnailUrl: getPeopleThumbnailUrl(person) };
    if (person.birthDate && !birthDate) {
      birthDate = person.birthDate;
    }
    choosingPerson = false;
  };

  const onSubmit = () => {
    if (!isValid) {
      return;
    }

    onClose({
      personId: linkedPerson?.id ?? null,
      name: name.trim(),
      gender: gender === 'unknown' ? null : gender,
      birthDate,
      deathDate,
      otherParentId: otherParentId === NO_PARENT ? null : otherParentId,
    });
  };
</script>

<FormModal
  {title}
  icon={member ? mdiPencilOutline : mdiAccountPlusOutline}
  size="medium"
  {onClose}
  {onSubmit}
  submitText={$t('save')}
  disabled={!isValid}
>
  <Stack gap={6}>
    <Field label={$t('family_member_person')}>
      {#if choosingPerson}
        <div class="flex flex-col gap-3 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
          <SearchBar bind:name={searchName} placeholder={$t('search_people')} showLoadingSpinner={false} />
          <div class="max-h-72 immich-scrollbar overflow-y-auto">
            {#if !people}
              <div class="flex justify-center p-6"><LoadingSpinner /></div>
            {:else if filteredPeople.length === 0}
              <Text size="small" color="muted" class="py-6 text-center">{$t('no_people_found')}</Text>
            {:else}
              <div class="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {#each filteredPeople as person (person.id)}
                  <button
                    type="button"
                    class="flex flex-col items-center gap-1 rounded-xl p-2 hover:bg-subtle"
                    onclick={() => selectPerson(person)}
                  >
                    <ImageThumbnail
                      circle
                      url={getPeopleThumbnailUrl(person)}
                      altText={person.name}
                      widthStyle="100%"
                    />
                    <span class="line-clamp-2 text-center text-xs">{person.name || $t('unnamed_person')}</span>
                  </button>
                {/each}
              </div>
            {/if}
          </div>
          <div>
            <Button size="small" variant="ghost" color="secondary" onclick={() => (choosingPerson = false)}>
              {$t('cancel')}
            </Button>
          </div>
        </div>
      {:else if linkedPerson}
        <HStack gap={3} class="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
          {#if linkedPerson.thumbnailUrl}
            <img src={linkedPerson.thumbnailUrl} alt="" class="size-12 rounded-full object-cover" />
          {:else}
            <FamilyPersonAvatar
              personId={linkedPerson.id}
              hasThumbnail={!!member?.hasThumbnail}
              name={linkedPerson.name || name}
              size={48}
            />
          {/if}
          <Text class="grow">{linkedPerson.name || name || $t('unnamed_person')}</Text>
          <Button size="small" variant="ghost" onclick={openPeople}>{$t('change')}</Button>
          <Button
            size="small"
            variant="ghost"
            color="secondary"
            leadingIcon={mdiLinkVariantOff}
            onclick={() => (linkedPerson = null)}
          >
            {$t('family_member_unlink_person')}
          </Button>
        </HStack>
      {:else}
        <div>
          <Button size="small" variant="outline" onclick={openPeople}>{$t('family_member_link_person')}</Button>
        </div>
      {/if}
      <HelperText>{$t('family_member_person_description')}</HelperText>
    </Field>

    {#if otherParents.length > 0}
      <Field label={$t('family_member_other_parent')}>
        <Select
          bind:value={otherParentId}
          options={[
            ...otherParents.map(({ id, name }) => ({ label: name || $t('unnamed_person'), value: id })),
            { label: $t('family_member_other_parent_unknown'), value: NO_PARENT },
          ]}
        />
        <HelperText>{$t('family_member_other_parent_description')}</HelperText>
      </Field>
    {/if}

    <Field label={$t('name')} required={!linkedPerson}>
      <Input bind:value={name} placeholder={linkedPerson?.name || undefined} />
      {#if linkedPerson}
        <HelperText>{$t('family_member_name_description')}</HelperText>
      {/if}
    </Field>

    <Field label={$t('family_member_gender')}>
      <Select
        bind:value={gender}
        options={[
          { label: $t('family_member_gender_unknown'), value: 'unknown' },
          { label: $t('family_member_gender_male'), value: FamilyMemberGender.Male },
          { label: $t('family_member_gender_female'), value: FamilyMemberGender.Female },
        ]}
      />
      <HelperText>{$t('family_member_gender_description')}</HelperText>
    </Field>

    <div class="grid gap-6 sm:grid-cols-2">
      <Field label={$t('date_of_birth')}>
        <DatePicker
          bind:value={() => toDate(birthDate), (value) => (birthDate = fromDate(value))}
          maxDate={toDate(deathDate) ?? DateTime.now()}
        />
      </Field>
      <Field label={$t('family_member_date_of_death')}>
        <DatePicker
          bind:value={() => toDate(deathDate), (value) => (deathDate = fromDate(value))}
          minDate={toDate(birthDate)}
          maxDate={DateTime.now()}
        />
      </Field>
    </div>
  </Stack>
</FormModal>
