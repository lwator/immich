<script lang="ts">
  import UserAvatar from '#lib/components/shared-components/UserAvatar.svelte';
  import { authManager } from '#lib/managers/auth-manager.svelte.ts';
  import { handleError } from '#lib/utils/handle-error.ts';
  import { getClusterGroupUsers, getMyUser, type UserResponseDto } from '@immich/sdk';
  import { FormModal, HelperText, LoadingSpinner, Stack, Text } from '@immich/ui';
  import { mdiAccountKeyOutline } from '@mdi/js';
  import { onMount } from 'svelte';
  import { t } from 'svelte-i18n';

  type Props = {
    onClose: (userId?: string) => void;
  };

  const { onClose }: Props = $props();

  let users = $state<UserResponseDto[]>();
  let userId = $state<string>();

  onMount(async () => {
    try {
      const { clusterGroupId } = await getMyUser();
      const members = await getClusterGroupUsers({ id: clusterGroupId });
      users = members.filter(({ id }) => id !== authManager.user.id);
    } catch (error) {
      handleError(error, $t('errors.unable_to_load_cluster_group'));
      users = [];
    }
  });

  const onSubmit = () => {
    if (userId) {
      onClose(userId);
    }
  };
</script>

<FormModal
  title={$t('family_tree_change_editor')}
  icon={mdiAccountKeyOutline}
  size="small"
  {onClose}
  {onSubmit}
  submitText={$t('family_tree_hand_over')}
  disabled={!userId}
>
  <Stack gap={4}>
    <HelperText>{$t('family_tree_change_editor_description')}</HelperText>

    {#if !users}
      <div class="flex justify-center p-6"><LoadingSpinner /></div>
    {:else if users.length === 0}
      <Text size="small" color="muted">{$t('family_tree_no_other_members')}</Text>
    {:else}
      <div role="radiogroup" aria-label={$t('users')}>
        {#each users as user (user.id)}
          <button
            type="button"
            role="radio"
            aria-checked={userId === user.id}
            class={[
              'flex w-full items-center gap-3 rounded-xl p-2 text-start hover:bg-subtle',
              { 'bg-primary/10 ring-2 ring-primary': userId === user.id },
            ]}
            onclick={() => (userId = user.id)}
          >
            <UserAvatar {user} size="md" />
            <div class="flex flex-col">
              <Text>{user.name}</Text>
              <Text size="tiny" color="muted">{user.email}</Text>
            </div>
          </button>
        {/each}
      </div>
    {/if}
  </Stack>
</FormModal>
