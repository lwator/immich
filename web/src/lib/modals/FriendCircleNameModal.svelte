<script lang="ts">
  import { Field, FormModal, Input } from '@immich/ui';
  import { mdiAccountGroupOutline } from '@mdi/js';
  import { t } from 'svelte-i18n';

  type Props = {
    name?: string;
    onClose: (name?: string) => void;
  };

  const { name: initialName = '', onClose }: Props = $props();

  let name = $state(initialName);
  const trimmed = $derived(name.trim());

  const onSubmit = () => {
    if (trimmed) {
      onClose(trimmed);
    }
  };
</script>

<FormModal
  title={initialName ? $t('friend_circle_rename') : $t('friend_circle_create')}
  icon={mdiAccountGroupOutline}
  size="small"
  {onClose}
  {onSubmit}
  submitText={$t('save')}
  disabled={!trimmed}
>
  <Field label={$t('name')} required>
    <Input autofocus bind:value={name} placeholder={$t('friend_circle_name_placeholder')} maxlength={100} />
  </Field>
</FormModal>
