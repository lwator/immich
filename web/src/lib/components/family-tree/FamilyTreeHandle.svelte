<script lang="ts">
  import { Icon } from '@immich/ui';

  type Props = {
    x: number;
    y: number;
    visible: boolean;
    icon: string;
    label: string;
    onclick: () => void;
  };

  const { x, y, visible, icon, label, onclick }: Props = $props();
</script>

<button
  type="button"
  class={[
    'absolute z-10 flex size-8 -translate-1/2 items-center justify-center rounded-full bg-primary text-light shadow-md ring-4 ring-light transition hover:scale-110 focus:outline-none focus-visible:opacity-100 focus-visible:ring-primary/50',
    visible ? 'opacity-100' : 'opacity-0 group-hover/couple:opacity-100 group-hover/node:opacity-100',
  ]}
  style:left="{x}px"
  style:top="{y}px"
  aria-label={label}
  title={label}
  onpointerdown={(event) => event.stopPropagation()}
  onclick={(event) => {
    event.stopPropagation();
    onclick();
  }}
>
  <Icon {icon} size="18" />
</button>
