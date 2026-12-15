<script lang="ts">
  import FamilyMemberNode from '#lib/components/family-tree/FamilyMemberNode.svelte';
  import FamilyTreeHandle from '#lib/components/family-tree/FamilyTreeHandle.svelte';
  import { FamilyGraph } from '#lib/utils/family-tree/family-graph.ts';
  import { NODE_HEIGHT, NODE_WIDTH, layoutFamilyTree } from '#lib/utils/family-tree/layout.ts';
  import { FamilyRelative, type FamilyTreeMemberResponseDto, type FamilyTreeRelationResponseDto } from '@immich/sdk';
  import { IconButton } from '@immich/ui';
  import { mdiAccountStarOutline, mdiFitToScreenOutline, mdiMinus, mdiPlus } from '@mdi/js';
  import { t } from 'svelte-i18n';

  type Props = {
    members: FamilyTreeMemberResponseDto[];
    relations: FamilyTreeRelationResponseDto[];
    selectedId?: string;
    meId?: string;
    labels: Record<string, string>;
    editing: boolean;
    onSelect: (id?: string) => void;
    onHover: (id?: string) => void;
    onAdd: (id: string, relative: FamilyRelative, otherParentId?: string) => void;
  };

  const { members, relations, selectedId, meId, labels, editing, onSelect, onHover, onAdd }: Props = $props();

  const MIN_SCALE = 0.15;
  const MAX_SCALE = 2.5;
  const PADDING = 32;
  // Below this scale names are unreadable, so the first view zooms in on the user instead of showing everything.
  const READABLE_SCALE = 0.7;
  const COUPLE_HANDLE_OFFSET = 44;

  const graph = $derived(new FamilyGraph(members, relations));
  const layout = $derived(layoutFamilyTree(graph));
  const nameOf = $derived(new Map(members.map((member) => [member.id, member.name || $t('unnamed_person')])));

  let viewport = $state<HTMLDivElement>();
  let viewportWidth = $state(0);
  let viewportHeight = $state(0);
  let scale = $state(1);
  let offsetX = $state(0);
  let offsetY = $state(0);
  let fitted = $state(false);
  let drag = $state<{ pointerId: number; x: number; y: number; moved: boolean }>();

  const clamp = (value: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));

  const fit = () => {
    if (!viewportWidth || !viewportHeight || layout.width === 0) {
      return;
    }

    scale = fitScale();
    offsetX = (viewportWidth - layout.width * scale) / 2;
    offsetY = Math.max(PADDING, (viewportHeight - layout.height * scale) / 2);
  };

  const fitScale = () =>
    clamp(Math.min(1, (viewportWidth - PADDING * 2) / layout.width, (viewportHeight - PADDING * 2) / layout.height));

  const centerOnMe = (nextScale: number) => {
    const node = meId ? layout.nodes.get(meId) : undefined;
    if (!node) {
      return false;
    }

    scale = nextScale;
    offsetX = viewportWidth / 2 - (node.x + NODE_WIDTH / 2) * scale;
    offsetY = viewportHeight / 2 - (node.y + NODE_HEIGHT / 2) * scale;
    return true;
  };

  const showMe = () => {
    if (!centerOnMe(clamp(Math.max(fitScale(), READABLE_SCALE, Math.min(scale, 1))))) {
      fit();
    }
  };

  const zoomAt = (factor: number, x = viewportWidth / 2, y = viewportHeight / 2) => {
    const next = clamp(scale * factor);
    offsetX = x - (x - offsetX) * (next / scale);
    offsetY = y - (y - offsetY) * (next / scale);
    scale = next;
  };

  export const focusMember = (id: string) => {
    const node = layout.nodes.get(id);
    if (!node) {
      return;
    }

    const right = (node.x + NODE_WIDTH) * scale + offsetX;
    const bottom = (node.y + NODE_HEIGHT) * scale + offsetY;
    const left = node.x * scale + offsetX;
    const top = node.y * scale + offsetY;
    if (left < 0 || top < 0 || right > viewportWidth || bottom > viewportHeight) {
      offsetX = viewportWidth / 2 - (node.x + NODE_WIDTH / 2) * scale;
      offsetY = viewportHeight / 2 - (node.y + NODE_HEIGHT / 2) * scale;
    }
  };

  $effect(() => {
    if (!fitted && viewportWidth && viewportHeight && layout.width > 0) {
      if (meId && fitScale() < READABLE_SCALE) {
        centerOnMe(READABLE_SCALE);
      } else {
        fit();
      }
      fitted = true;
    }
  });

  $effect(() => {
    const element = viewport;
    if (!element) {
      return;
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      zoomAt(Math.exp(-event.deltaY * 0.0015), event.clientX - rect.left, event.clientY - rect.top);
    };

    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  });

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) {
      return;
    }
    viewport!.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) {
      return;
    }
    offsetX += dx;
    offsetY += dy;
    drag = { ...drag, x: event.clientX, y: event.clientY, moved: true };
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    if (!drag.moved) {
      onSelect();
    }
    drag = undefined;
  };

  const onKeydown = (event: KeyboardEvent) => {
    const step = 60;
    switch (event.key) {
      case '+':
      case '=': {
        zoomAt(1.2);
        break;
      }
      case '-': {
        zoomAt(1 / 1.2);
        break;
      }
      case '0': {
        fit();
        break;
      }
      case 'h': {
        showMe();
        break;
      }
      case 'ArrowLeft': {
        offsetX += step;
        break;
      }
      case 'ArrowRight': {
        offsetX -= step;
        break;
      }
      case 'ArrowUp': {
        offsetY += step;
        break;
      }
      case 'ArrowDown': {
        offsetY -= step;
        break;
      }
      case 'Escape': {
        onSelect();
        break;
      }
      default: {
        return;
      }
    }
    event.preventDefault();
  };
</script>

<div class="relative size-full overflow-hidden">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={viewport}
    bind:clientWidth={viewportWidth}
    bind:clientHeight={viewportHeight}
    class={['size-full touch-none select-none focus:outline-none', drag?.moved ? 'cursor-grabbing' : 'cursor-grab']}
    role="application"
    aria-label={$t('family_tree')}
    tabindex="0"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={() => (drag = undefined)}
    onkeydown={onKeydown}
  >
    <div
      class="absolute top-0 left-0 origin-top-left"
      style:width="{layout.width}px"
      style:height="{layout.height}px"
      style:transform="translate({offsetX}px, {offsetY}px) scale({scale})"
    >
      <svg
        class="pointer-events-none absolute inset-0 text-gray-400 dark:text-gray-600"
        width={layout.width}
        height={layout.height}
        aria-hidden="true"
      >
        {#each layout.lines as line (line.id)}
          <path
            d={line.d}
            fill="none"
            stroke="currentColor"
            stroke-width={line.kind === 'partner' ? 3 : 2}
            stroke-dasharray={line.kind === 'sibling' ? '6 6' : undefined}
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        {/each}
      </svg>

      {#each members as member (member.id)}
        {const node = $derived(layout.nodes.get(member.id))}
        {#if node}
          <FamilyMemberNode
            {member}
            x={node.x}
            y={node.y}
            selected={member.id === selectedId}
            isMe={member.id === meId}
            label={labels[member.id]}
            {editing}
            canAddParent={graph.parentsOf(member.id).size < 2}
            {onSelect}
            {onHover}
            {onAdd}
          />
        {/if}
      {/each}

      {#if editing}
        {#each layout.couples as couple (couple.id)}
          <div
            class="group/couple absolute size-12 -translate-1/2"
            style:left="{couple.x}px"
            style:top="{couple.y + COUPLE_HANDLE_OFFSET}px"
          >
            <FamilyTreeHandle
              x={24}
              y={24}
              visible={selectedId === couple.first || selectedId === couple.second}
              icon={mdiPlus}
              label={$t('family_add_child_of_couple', {
                values: { first: nameOf.get(couple.first), second: nameOf.get(couple.second) },
              })}
              onclick={() => onAdd(couple.first, FamilyRelative.Child, couple.second)}
            />
          </div>
        {/each}
      {/if}
    </div>
  </div>

  {#if !editing}
    <p
      class="pointer-events-none absolute inset-s-4 bottom-4 max-w-[calc(100%-6rem)] rounded-full bg-light/80 px-3 py-1 text-xs text-gray-500 shadow-sm backdrop-blur-sm dark:text-gray-400"
    >
      {$t('family_tree_view_hint')}
    </p>
  {/if}

  <div class="absolute inset-e-4 bottom-4 flex flex-col gap-2">
    {#if meId}
      <IconButton
        icon={mdiAccountStarOutline}
        aria-label={$t('family_tree_show_me')}
        title={$t('family_tree_show_me')}
        shape="round"
        color="primary"
        variant="filled"
        onclick={showMe}
      />
    {/if}
    <IconButton
      icon={mdiPlus}
      aria-label={$t('zoom_image')}
      shape="round"
      color="secondary"
      variant="filled"
      onclick={() => zoomAt(1.2)}
    />
    <IconButton
      icon={mdiMinus}
      aria-label={$t('family_tree_zoom_out')}
      shape="round"
      color="secondary"
      variant="filled"
      onclick={() => zoomAt(1 / 1.2)}
    />
    <IconButton
      icon={mdiFitToScreenOutline}
      aria-label={$t('family_tree_fit')}
      shape="round"
      color="secondary"
      variant="filled"
      onclick={fit}
    />
  </div>
</div>
