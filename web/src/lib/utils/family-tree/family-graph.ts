import { FamilyRelationType } from '@immich/sdk';

export type FamilyGraphMember = { id: string };

export type FamilyGraphRelation = {
  id?: string;
  fromMemberId: string;
  toMemberId: string;
  type: FamilyRelationType;
};

const add = (map: Map<string, Set<string>>, key: string, value: string) => {
  const set = map.get(key);
  if (set) {
    set.add(value);
  } else {
    map.set(key, new Set([value]));
  }
};

export class FamilyGraph {
  readonly ids: string[];
  readonly parents = new Map<string, Set<string>>();
  readonly children = new Map<string, Set<string>>();
  readonly partners = new Map<string, Set<string>>();
  readonly siblings = new Map<string, Set<string>>();

  constructor(members: FamilyGraphMember[], relations: FamilyGraphRelation[]) {
    this.ids = members.map(({ id }) => id);
    const known = new Set(this.ids);

    for (const { fromMemberId, toMemberId, type } of relations) {
      if (!known.has(fromMemberId) || !known.has(toMemberId)) {
        continue;
      }

      switch (type) {
        case FamilyRelationType.Parent: {
          add(this.parents, toMemberId, fromMemberId);
          add(this.children, fromMemberId, toMemberId);
          break;
        }
        case FamilyRelationType.Partner: {
          add(this.partners, fromMemberId, toMemberId);
          add(this.partners, toMemberId, fromMemberId);
          break;
        }
        case FamilyRelationType.Sibling: {
          add(this.siblings, fromMemberId, toMemberId);
          add(this.siblings, toMemberId, fromMemberId);
          break;
        }
      }
    }
  }

  parentsOf(id: string) {
    return this.parents.get(id) ?? new Set<string>();
  }

  childrenOf(id: string) {
    return this.children.get(id) ?? new Set<string>();
  }

  partnersOf(id: string) {
    return this.partners.get(id) ?? new Set<string>();
  }

  siblingsOf(id: string) {
    return this.siblings.get(id) ?? new Set<string>();
  }

  siblingGroups() {
    const groupOf = new Map<string, string>();
    const groups = new Map<string, string[]>();

    for (const id of this.ids) {
      if (groupOf.has(id) || this.siblingsOf(id).size === 0) {
        continue;
      }

      const group: string[] = [];
      const queue = [id];
      groupOf.set(id, id);
      while (queue.length > 0) {
        const current = queue.shift()!;
        group.push(current);
        for (const sibling of this.siblingsOf(current)) {
          if (groupOf.has(sibling)) {
            continue;
          }

          groupOf.set(sibling, id);
          queue.push(sibling);
        }
      }
      groups.set(id, group);
    }

    return { groupOf, groups };
  }
}
