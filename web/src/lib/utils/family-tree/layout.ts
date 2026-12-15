import { FamilyGraph } from '#lib/utils/family-tree/family-graph.ts';

export const NODE_WIDTH = 136;
export const NODE_HEIGHT = 172;
export const AVATAR_CENTER_Y = 56;

const PARTNER_GAP = 40;
const SIBLING_GAP = 28;
const FAMILY_GAP = 72;
const ROW_GAP = 104;
const MARGIN = 48;
const SWEEPS = 4;
const BUS_LANE_GAP = 12;

export type LayoutNode = { id: string; x: number; y: number; generation: number };

export type LayoutLine = { id: string; kind: 'partner' | 'descent' | 'sibling'; d: string };

export type LayoutCouple = { id: string; first: string; second: string; x: number; y: number };

export type FamilyLayout = {
  nodes: Map<string, LayoutNode>;
  lines: LayoutLine[];
  couples: LayoutCouple[];
  width: number;
  height: number;
};

type Block = { members: string[]; generation: number; x: number };

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

const blockWidth = (block: Block) => block.members.length * NODE_WIDTH + (block.members.length - 1) * PARTNER_GAP;

const assignGenerations = (graph: FamilyGraph) => {
  const generation = new Map(graph.ids.map((id) => [id, 0]));
  const parentEdges = graph.ids.flatMap((child) => [...graph.parentsOf(child)].map((parent) => [parent, child]));
  // Children of the same parent are siblings even without an explicit sibling relation, so they share a row:
  // when one of them marries into a deeper generation, the whole family follows instead of staying a row too high.
  const sharedParentSiblings = (id: string) =>
    [...graph.parentsOf(id)].flatMap((parent) => [...graph.childrenOf(parent)]);
  const levelPairs = graph.ids.flatMap((id) =>
    [...new Set([...graph.partnersOf(id), ...graph.siblingsOf(id), ...sharedParentSiblings(id)])]
      .filter((other) => id < other)
      .map((other) => [id, other]),
  );
  const limit = graph.ids.length * 4 + 10;

  const relax = () => {
    for (let pass = 0; pass < limit; pass++) {
      let changed = false;
      for (const [parent, child] of parentEdges) {
        const minimum = generation.get(parent)! + 1;
        if (!(generation.get(child)! < minimum)) {
          continue;
        }

        generation.set(child, minimum);
        changed = true;
      }
      for (const [first, second] of levelPairs) {
        const level = Math.max(generation.get(first)!, generation.get(second)!);
        if (generation.get(first)! === level && generation.get(second)! === level) {
          continue;
        }

        generation.set(first, level);
        generation.set(second, level);
        changed = true;
      }
      if (!changed) {
        return;
      }
    }
  };

  relax();

  for (let pass = 0; pass < limit; pass++) {
    let changed = false;
    for (const id of graph.ids) {
      const children = [...graph.childrenOf(id)];
      if (graph.parentsOf(id).size > 0 || children.length === 0) {
        continue;
      }

      const target = Math.min(...children.map((child) => generation.get(child)!)) - 1;
      if (!(target > generation.get(id)!)) {
        continue;
      }

      generation.set(id, target);
      changed = true;
    }

    if (!changed) {
      break;
    }
    relax();
  }

  const lowest = Math.min(...generation.values());
  for (const [id, value] of generation) {
    generation.set(id, value - lowest);
  }

  return generation;
};

const buildBlocks = (graph: FamilyGraph, generation: Map<string, number>) => {
  const blockOf = new Map<string, Block>();
  const blocks: Block[] = [];

  for (const id of graph.ids) {
    if (blockOf.has(id)) {
      continue;
    }

    const level = generation.get(id)!;
    const members: string[] = [];
    const queue = [id];
    const seen = new Set([id]);
    while (queue.length > 0) {
      const current = queue.shift()!;
      members.push(current);
      for (const partner of graph.partnersOf(current)) {
        if (seen.has(partner) || generation.get(partner) !== level) {
          continue;
        }

        seen.add(partner);
        queue.push(partner);
      }
    }

    if (members.length > 2) {
      const degree = (member: string) => graph.partnersOf(member).size;
      const hub = [...members].sort((a, b) => degree(b) - degree(a))[0];
      const others = members.filter((member) => member !== hub);
      const half = Math.floor(others.length / 2);
      members.splice(0, members.length, ...others.slice(0, half), hub, ...others.slice(half));
    }

    const block = { members, generation: level, x: 0 };
    blocks.push(block);
    for (const member of members) {
      blockOf.set(member, block);
    }
  }

  return { blocks, blockOf };
};

const initialRows = (graph: FamilyGraph, blocks: Block[], blockOf: Map<string, Block>) => {
  const rows: Block[][] = [];
  const visited = new Set<Block>();

  const visit = (block: Block) => {
    if (visited.has(block)) {
      return;
    }
    visited.add(block);
    (rows[block.generation] ??= []).push(block);

    for (const member of block.members) {
      for (const child of graph.childrenOf(member)) {
        visit(blockOf.get(child)!);
      }
    }
  };

  for (const block of [...blocks].sort((a, b) => a.generation - b.generation)) {
    visit(block);
  }

  return Array.from({ length: rows.length }, (_, index) => rows[index] ?? []);
};

const orderRows = (graph: FamilyGraph, rows: Block[][]) => {
  // Positions are normalized to 0..1 per row so that keys from neighbouring rows of different lengths compare.
  const position = new Map<string, number>();
  const index = (row: Block[]) => {
    for (const [blockIndex, block] of row.entries()) {
      for (const [memberIndex, member] of block.members.entries()) {
        position.set(member, (blockIndex + (memberIndex + 0.5) / block.members.length) / row.length);
      }
    }
  };
  for (const row of rows) {
    index(row);
  }

  // A child entered with one parent only belongs to the family of that parent's couple when there is exactly one,
  // so a missing second parent does not split the siblings into two families.
  const parentSets = new Set(graph.ids.map((id) => [...graph.parentsOf(id)].sort().join(',')));
  const familyOf = (member: string) => {
    const parents = [...graph.parentsOf(member)].sort();
    if (parents.length === 1) {
      const couples = [...parentSets].filter((key) => key.split(',').length > 1 && key.split(',').includes(parents[0]));
      if (couples.length === 1) {
        return couples[0];
      }
    }
    return parents.join(',');
  };
  const familiesOf = (block: Block) => [
    ...new Set(block.members.map((member) => familyOf(member)).filter((key) => key.length > 0)),
  ];

  const reorder = (row: Block[], neighbours: (member: string) => Set<string>) => {
    const positionOf = (ids: string[], fallback: number) => {
      const known = ids.filter((id) => position.has(id));
      return known.length > 0 ? mean(known.map((id) => position.get(id)!)) : fallback;
    };

    const keyed = row.map((block, blockIndex) => {
      const families = familiesOf(block);
      const own = mean(block.members.map((member) => position.get(member)!));
      const key = positionOf(
        block.members.flatMap((member) => [...neighbours(member)]),
        own,
      );
      // Orders siblings among themselves: towards their own children and towards the family they married into.
      // A child who married into another family points at the in-laws instead, so the sibling whose child links two
      // families ends up on the side of the other family and the descent lines do not cross the cousins.
      const familyParents = new Set(families.flatMap((family) => family.split(',')));
      const towardsInLaws = (child: string) => {
        const inLaws = [...graph.partnersOf(child)].flatMap((partner) => [...graph.parentsOf(partner)]);
        return inLaws.length > 0 ? inLaws : [child];
      };
      const relatives = block.members.flatMap((member) => [
        ...[...graph.childrenOf(member)].flatMap((child) => towardsInLaws(child)),
        ...[...graph.parentsOf(member)].filter((parent) => families.length !== 1 || !familyParents.has(parent)),
      ]);
      return { block, families, key, secondary: positionOf(relatives, own), blockIndex };
    });

    // Siblings stay together: every block is pulled to the mean key of its family, and a couple that joins two
    // families sits between them, so neither family is split by the other one or by an in-law family.
    const familyKeys = new Map<string, number[]>();
    for (const { families, key } of keyed) {
      for (const family of families) {
        familyKeys.set(family, [...(familyKeys.get(family) ?? []), ...(families.length === 1 ? [key] : [])]);
      }
    }
    const familyKey = new Map(
      [...familyKeys].map(([family, keys]) => {
        const all = keyed.filter(({ families }) => families.includes(family)).map(({ key }) => key);
        return [family, mean(keys.length > 0 ? keys : all)];
      }),
    );
    const sortKey = ({ families, key, secondary }: (typeof keyed)[number]) =>
      families.length > 0 ? mean(families.map((family) => familyKey.get(family)!)) + secondary * 1e-3 : key;

    keyed.sort((a, b) => sortKey(a) - sortKey(b) || a.blockIndex - b.blockIndex);
    row.splice(0, row.length, ...keyed.map(({ block }) => block));
    index(row);
  };

  const down = () => {
    for (let level = 1; level < rows.length; level++) {
      reorder(rows[level], (member) => graph.parentsOf(member));
    }
  };
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    down();
    for (let level = rows.length - 2; level >= 0; level--) {
      reorder(rows[level], (member) => graph.childrenOf(member));
    }
  }
  down();
};

const placeRows = (graph: FamilyGraph, rows: Block[][], blockOf: Map<string, Block>) => {
  const centerOf = (id: string) => {
    const block = blockOf.get(id)!;
    return block.x + block.members.indexOf(id) * (NODE_WIDTH + PARTNER_GAP) + NODE_WIDTH / 2;
  };

  const parentKey = (block: Block) =>
    block.members.map((member) => [...graph.parentsOf(member)].sort().join(',')).find(Boolean) ?? '';

  const gapBetween = (left: Block, right: Block) => {
    const key = parentKey(left);
    return key && key === parentKey(right) ? SIBLING_GAP : FAMILY_GAP;
  };

  const place = (row: Block[], desired: (block: Block) => number | undefined) => {
    let right = -Infinity;
    let previous: Block | undefined;
    for (const block of row) {
      const center = desired(block);
      const wanted = center === undefined ? block.x : center - blockWidth(block) / 2;
      const minimum = previous ? right + gapBetween(previous, block) : -Infinity;
      block.x = Math.max(wanted, minimum);
      right = block.x + blockWidth(block);
      previous = block;
    }
  };

  for (const row of rows) {
    let x = 0;
    let previous: Block | undefined;
    for (const block of row) {
      x += previous ? gapBetween(previous, block) : 0;
      block.x = x;
      x += blockWidth(block);
      previous = block;
    }
  }

  const desiredFrom = (neighbours: (member: string) => Set<string>) => (block: Block) => {
    const related = block.members.flatMap((member) => [...neighbours(member)]);
    return related.length > 0 ? mean(related.map((id) => centerOf(id))) : undefined;
  };

  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    for (let level = 1; level < rows.length; level++) {
      place(
        rows[level],
        desiredFrom((member) => graph.parentsOf(member)),
      );
    }
    for (let level = rows.length - 2; level >= 0; level--) {
      place(
        rows[level],
        desiredFrom((member) => graph.childrenOf(member)),
      );
    }
  }
};

const buildCouples = (graph: FamilyGraph, nodes: Map<string, LayoutNode>) => {
  const couples: LayoutCouple[] = [];
  for (const id of graph.ids) {
    for (const partner of graph.partnersOf(id)) {
      const [first, second] = [nodes.get(id)!, nodes.get(partner)!].sort((a, b) => a.x - b.x);
      if (id > partner || first.y !== second.y) {
        continue;
      }

      couples.push({
        id: `${id}:${partner}`,
        first: first.id,
        second: second.id,
        x: (first.x + NODE_WIDTH + second.x) / 2,
        y: first.y + AVATAR_CENTER_Y,
      });
    }
  }
  return couples;
};

const assignBusLanes = (families: { key: string; top: number; left: number; right: number }[]) => {
  const busY = new Map<string, number>();
  const byRow = new Map<number, typeof families>();
  for (const family of families) {
    byRow.set(family.top, [...(byRow.get(family.top) ?? []), family]);
  }

  for (const [top, row] of byRow) {
    const laneEnds: number[] = [];
    const laneOf = new Map<string, number>();
    for (const family of [...row].sort((a, b) => a.left - b.left)) {
      let lane = laneEnds.findIndex((end) => family.left > end + BUS_LANE_GAP);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(family.right);
      } else {
        laneEnds[lane] = family.right;
      }
      laneOf.set(family.key, lane);
    }

    const spacing = Math.min(BUS_LANE_GAP, (ROW_GAP - 40) / Math.max(1, laneEnds.length - 1));
    for (const [key, lane] of laneOf) {
      busY.set(key, top - ROW_GAP / 2 + (lane - (laneEnds.length - 1) / 2) * spacing);
    }
  }

  return busY;
};

const buildLines = (graph: FamilyGraph, nodes: Map<string, LayoutNode>) => {
  const lines: LayoutLine[] = [];
  const center = (id: string) => nodes.get(id)!.x + NODE_WIDTH / 2;

  for (const id of graph.ids) {
    for (const partner of graph.partnersOf(id)) {
      if (id > partner) {
        continue;
      }
      const [left, right] = [nodes.get(id)!, nodes.get(partner)!].sort((a, b) => a.x - b.x);
      const y = left.y + AVATAR_CENTER_Y;
      const d =
        left.y === right.y
          ? `M ${left.x + NODE_WIDTH} ${y} H ${right.x}`
          : `M ${center(left.id)} ${y} L ${center(right.id)} ${right.y + AVATAR_CENTER_Y}`;
      lines.push({ id: `partner:${id}:${partner}`, kind: 'partner', d });
    }
  }

  const families = new Map<string, { parents: string[]; children: string[] }>();
  for (const child of graph.ids) {
    const parents = [...graph.parentsOf(child)].sort();
    if (parents.length === 0) {
      continue;
    }
    const key = parents.join(',');
    const family = families.get(key) ?? { parents, children: [] };
    family.children.push(child);
    families.set(key, family);
  }

  const sourceXOf = (parents: string[]) => mean(parents.map((id) => center(id)));
  const busY = assignBusLanes(
    [...families].map(([key, { parents, children }]) => {
      const xs = [sourceXOf(parents), ...children.map((id) => center(id))];
      return {
        key,
        top: Math.min(...children.map((id) => nodes.get(id)!.y)),
        left: Math.min(...xs),
        right: Math.max(...xs),
      };
    }),
  );

  for (const [key, { parents, children }] of families) {
    const parentNodes = parents.map((id) => nodes.get(id)!);
    const sourceX = sourceXOf(parents);
    const isCouple =
      parentNodes.length === 2 && parentNodes[0].y === parentNodes[1].y && graph.partnersOf(parents[0]).has(parents[1]);
    const sourceY = isCouple
      ? parentNodes[0].y + AVATAR_CENTER_Y
      : Math.max(...parentNodes.map((node) => node.y)) + NODE_HEIGHT;
    const y = busY.get(key)!;
    const xs = [sourceX, ...children.map((id) => center(id))];

    const segments = [`M ${sourceX} ${sourceY} V ${y}`, `M ${Math.min(...xs)} ${y} H ${Math.max(...xs)}`];
    for (const child of children) {
      segments.push(`M ${center(child)} ${y} V ${nodes.get(child)!.y}`);
    }
    lines.push({ id: `descent:${key}`, kind: 'descent', d: segments.join(' ') });
  }

  const { groups } = graph.siblingGroups();
  for (const [groupId, members] of groups) {
    const parentKeys = new Set(members.map((member) => [...graph.parentsOf(member)].sort().join(',')));
    const [onlyKey] = parentKeys;
    if (parentKeys.size === 1 && onlyKey) {
      continue;
    }

    const top = Math.min(...members.map((member) => nodes.get(member)!.y));
    const y = top - 18;
    const xs = members.map((member) => center(member));
    const segments = [`M ${Math.min(...xs)} ${y} H ${Math.max(...xs)}`];
    for (const member of members) {
      segments.push(`M ${center(member)} ${y} V ${nodes.get(member)!.y}`);
    }
    lines.push({ id: `sibling:${groupId}`, kind: 'sibling', d: segments.join(' ') });
  }

  return lines;
};

export const layoutFamilyTree = (graph: FamilyGraph): FamilyLayout => {
  if (graph.ids.length === 0) {
    return { nodes: new Map(), lines: [], couples: [], width: 0, height: 0 };
  }

  const generation = assignGenerations(graph);
  const { blocks, blockOf } = buildBlocks(graph, generation);
  const rows = initialRows(graph, blocks, blockOf);
  orderRows(graph, rows);
  placeRows(graph, rows, blockOf);

  const left = Math.min(...blocks.map((block) => block.x));
  const nodes = new Map<string, LayoutNode>();
  for (const block of blocks) {
    for (const [index, id] of block.members.entries()) {
      nodes.set(id, {
        id,
        generation: block.generation,
        x: block.x - left + MARGIN + index * (NODE_WIDTH + PARTNER_GAP),
        y: MARGIN + block.generation * (NODE_HEIGHT + ROW_GAP),
      });
    }
  }

  const width = Math.max(...blocks.map((block) => block.x - left + blockWidth(block))) + MARGIN * 2;
  const height = rows.length * NODE_HEIGHT + (rows.length - 1) * ROW_GAP + MARGIN * 2;

  return { nodes, lines: buildLines(graph, nodes), couples: buildCouples(graph, nodes), width, height };
};
