import { FamilyGraph } from '#lib/utils/family-tree/family-graph.ts';
import { FamilyMemberGender } from '@immich/sdk';
import type { Translations } from 'svelte-i18n';

export type Kinship =
  | { kind: 'blood'; up: number; down: number; half: boolean; sibling?: string }
  | { kind: 'partner' }
  | { kind: 'partner-relative'; up: number; down: number; sibling?: string }
  | { kind: 'relative-partner'; up: number; down: number; sibling?: string; relative?: string };

export type KinshipLabel = {
  key: Translations;
  values: Record<string, string | number>;
};

type Distance = { up: number; down: number };

const VIRTUAL_PARENT = 'sibling-group:';

const total = ({ up, down }: Distance) => up + down;

export class KinshipCalculator {
  private ancestorCache = new Map<string, Map<string, number>>();
  private virtualParentOf: Map<string, string>;

  constructor(private graph: FamilyGraph) {
    const { groupOf } = graph.siblingGroups();
    this.virtualParentOf = new Map([...groupOf].map(([id, group]) => [id, `${VIRTUAL_PARENT}${group}`]));
  }

  private ancestors(id: string) {
    const cached = this.ancestorCache.get(id);
    if (cached) {
      return cached;
    }

    const distances = new Map<string, number>([[id, 0]]);
    const queue = [id];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const distance = distances.get(current)!;
      const parents = [...this.graph.parentsOf(current)];
      const virtualParent = this.virtualParentOf.get(current);
      if (virtualParent) {
        parents.push(virtualParent);
      }

      for (const parent of parents) {
        if (distances.has(parent)) {
          continue;
        }

        distances.set(parent, distance + 1);
        queue.push(parent);
      }
    }

    this.ancestorCache.set(id, distances);
    return distances;
  }

  private blood(fromId: string, toId: string): Distance | undefined {
    const fromAncestors = this.ancestors(fromId);
    const toAncestors = this.ancestors(toId);

    let best: Distance | undefined;
    for (const [ancestor, up] of fromAncestors) {
      const down = toAncestors.get(ancestor);
      if (down === undefined) {
        continue;
      }

      const candidate = { up, down };
      if (!best || total(candidate) < total(best)) {
        best = candidate;
      }
    }

    return best;
  }

  private isHalfSibling(fromId: string, toId: string) {
    const fromParents = this.graph.parentsOf(fromId);
    const toParents = this.graph.parentsOf(toId);
    const shared = [...fromParents].filter((parent) => toParents.has(parent)).length;
    return shared === 1 && (fromParents.size > 1 || toParents.size > 1);
  }

  private siblingOnPath(fromId: string, toId: string, down: number) {
    for (const [ancestor, distance] of this.ancestors(toId)) {
      if (distance !== down - 1 || ancestor.startsWith(VIRTUAL_PARENT)) {
        continue;
      }

      const blood = this.blood(fromId, ancestor);
      if (blood?.up === 1 && blood.down === 1) {
        return ancestor;
      }
    }
  }

  get(fromId: string, toId: string): Kinship | undefined {
    if (fromId === toId) {
      return undefined;
    }

    const blood = this.blood(fromId, toId);
    if (blood) {
      const half = blood.up === 1 && blood.down === 1 && this.isHalfSibling(fromId, toId);
      const sibling = blood.up === 1 && blood.down >= 2 ? this.siblingOnPath(fromId, toId, blood.down) : undefined;
      return { kind: 'blood', ...blood, half, sibling };
    }

    if (this.graph.partnersOf(fromId).has(toId)) {
      return { kind: 'partner' };
    }

    let best: (Kinship & Distance) | undefined;
    const consider = (candidate: Kinship & Distance) => {
      if (!best || total(candidate) < total(best)) {
        best = candidate;
      }
    };

    for (const partner of this.graph.partnersOf(toId)) {
      const distance = this.blood(fromId, partner);
      if (!distance) {
        continue;
      }

      const sibling =
        distance.up === 1 && distance.down >= 2 ? this.siblingOnPath(fromId, partner, distance.down) : undefined;
      consider({ kind: 'relative-partner', ...distance, sibling, relative: partner });
    }

    for (const partner of this.graph.partnersOf(fromId)) {
      const distance = this.blood(partner, toId);
      if (!distance) {
        continue;
      }

      const sibling =
        distance.up === 1 && distance.down >= 2 ? this.siblingOnPath(partner, toId, distance.down) : undefined;
      consider({ kind: 'partner-relative', ...distance, sibling });
    }

    return best;
  }
}

const greats = (generations: number) => ({ greats: generations - 2 });

const bloodLabel = ({ up, down, half }: { up: number; down: number; half: boolean }): KinshipLabel => {
  if (down === 0) {
    if (up === 1) {
      return { key: 'family_relation_parent', values: {} };
    }
    return up === 2
      ? { key: 'family_relation_grandparent', values: {} }
      : { key: 'family_relation_great_grandparent', values: greats(up) };
  }

  if (up === 0) {
    if (down === 1) {
      return { key: 'family_relation_child', values: {} };
    }
    return down === 2
      ? { key: 'family_relation_grandchild', values: {} }
      : { key: 'family_relation_great_grandchild', values: greats(down) };
  }

  if (up === 1 && down === 1) {
    return { key: half ? 'family_relation_half_sibling' : 'family_relation_sibling', values: {} };
  }

  if (down === 1) {
    return up === 2
      ? { key: 'family_relation_uncle', values: {} }
      : { key: 'family_relation_great_uncle', values: greats(up) };
  }

  if (up === 1) {
    return down === 2
      ? { key: 'family_relation_nephew', values: {} }
      : { key: 'family_relation_grand_nephew', values: greats(down) };
  }

  // `older` marks a cousin of an older generation (a parent's or grandparent's cousin), whom some languages call an aunt
  // or uncle.
  return {
    key: 'family_relation_cousin',
    values: { degree: Math.min(up, down) - 1, removed: Math.abs(up - down), older: up > down ? 'yes' : 'no' },
  };
};

const marriageLabel = (kinship: { kind: 'partner-relative' | 'relative-partner'; up: number; down: number }) => {
  const { up, down } = kinship;
  const isRelativePartner = kinship.kind === 'relative-partner';

  if (up === 1 && down === 0) {
    return isRelativePartner ? 'family_relation_step_parent' : 'family_relation_parent_in_law';
  }
  if (up === 0 && down === 1) {
    return isRelativePartner ? 'family_relation_child_in_law' : 'family_relation_step_child';
  }
  if (up === 1 && down === 1) {
    return 'family_relation_sibling_in_law';
  }
  if (up === 2 && down === 0) {
    return isRelativePartner ? 'family_relation_step_grandparent' : 'family_relation_grandparent_in_law';
  }
  if (up === 2 && down === 1) {
    return 'family_relation_uncle';
  }
  if (up === 1 && down === 2) {
    return isRelativePartner ? 'family_relation_nephew_in_law' : 'family_relation_nephew';
  }
  return 'family_relation_by_marriage';
};

type Gender = FamilyMemberGender | null | undefined;

export const getKinshipLabel = (
  kinship: Kinship,
  gender: Gender,
  genderOf: (id: string) => Gender = () => undefined,
): KinshipLabel => {
  const genderOrOther = (id?: string) => (id ? genderOf(id) : undefined) ?? 'other';
  const values = {
    gender: gender ?? 'other',
    sibling: genderOrOther('sibling' in kinship ? kinship.sibling : undefined),
    relative: genderOrOther('relative' in kinship ? kinship.relative : undefined),
  };

  switch (kinship.kind) {
    case 'blood': {
      const label = bloodLabel(kinship);
      return { key: label.key, values: { ...label.values, ...values } };
    }
    case 'partner': {
      return { key: 'family_relation_partner', values };
    }
    default: {
      return { key: marriageLabel(kinship), values };
    }
  }
};
