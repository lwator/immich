import { FamilyGraph, type FamilyGraphRelation } from '#lib/utils/family-tree/family-graph.ts';
import { NODE_HEIGHT, NODE_WIDTH, layoutFamilyTree } from '#lib/utils/family-tree/layout.ts';
import { FamilyRelationType } from '@immich/sdk';

const parent = (fromMemberId: string, toMemberId: string): FamilyGraphRelation => ({
  fromMemberId,
  toMemberId,
  type: FamilyRelationType.Parent,
});
const partner = (fromMemberId: string, toMemberId: string): FamilyGraphRelation => ({
  fromMemberId,
  toMemberId,
  type: FamilyRelationType.Partner,
});

const layout = (ids: string[], relations: FamilyGraphRelation[]) =>
  layoutFamilyTree(
    new FamilyGraph(
      ids.map((id) => ({ id })),
      relations,
    ),
  );

const overlaps = (nodes: ReturnType<typeof layout>['nodes']) => {
  const list = [...nodes.values()];
  return list.some((a, index) =>
    list
      .slice(index + 1)
      .some((b) => a.y === b.y && Math.abs(a.x - b.x) < NODE_WIDTH && Math.abs(a.y - b.y) < NODE_HEIGHT),
  );
};

describe('layoutFamilyTree', () => {
  it('should return an empty layout without members', () => {
    expect(layout([], [])).toMatchObject({ width: 0, height: 0, lines: [] });
  });

  it('should place children below their parents and partners side by side', () => {
    const result = layout(['dad', 'mom', 'kid'], [partner('dad', 'mom'), parent('dad', 'kid'), parent('mom', 'kid')]);
    const [dad, mom, kid] = ['dad', 'mom', 'kid'].map((id) => result.nodes.get(id)!);

    expect(dad.generation).toBe(0);
    expect(mom.generation).toBe(0);
    expect(kid.generation).toBe(1);
    expect(kid.y).toBeGreaterThan(dad.y);
    expect(Math.abs(dad.x - mom.x)).toBeGreaterThanOrEqual(NODE_WIDTH);
    expect(result.lines.map(({ kind }) => kind).toSorted()).toEqual(['descent', 'partner']);
  });

  it('should center a single child under the couple', () => {
    const result = layout(['dad', 'mom', 'kid'], [partner('dad', 'mom'), parent('dad', 'kid'), parent('mom', 'kid')]);
    const [dad, mom, kid] = ['dad', 'mom', 'kid'].map((id) => result.nodes.get(id)!);

    expect(kid.x + NODE_WIDTH / 2).toBeCloseTo((dad.x + mom.x + NODE_WIDTH) / 2);
  });

  it('should keep a partner from another family on the same row', () => {
    const result = layout(
      ['grandpa', 'son', 'wife', 'in-law'],
      [parent('grandpa', 'son'), partner('son', 'wife'), parent('in-law', 'wife')],
    );

    expect(result.nodes.get('son')!.generation).toBe(result.nodes.get('wife')!.generation);
    expect(result.nodes.get('in-law')!.generation).toBe(0);
  });

  it('should pull ancestors down to their descendants', () => {
    const result = layout(['a', 'b', 'c', 'd'], [parent('a', 'b'), parent('b', 'c'), parent('d', 'c')]);

    expect(result.nodes.get('d')!.generation).toBe(result.nodes.get('b')!.generation);
  });

  it('should not overlap nodes in larger families', () => {
    const ids = ['g1', 'g2', 'p1', 'p2', 'p3', 's1', 's2', 'c1', 'c2', 'c3', 'c4', 'c5'];
    const result = layout(ids, [
      partner('g1', 'g2'),
      ...['p1', 'p2', 'p3'].flatMap((child) => [parent('g1', child), parent('g2', child)]),
      partner('p1', 's1'),
      partner('p3', 's2'),
      parent('p1', 'c1'),
      parent('s1', 'c1'),
      parent('p1', 'c2'),
      parent('s1', 'c2'),
      parent('p2', 'c3'),
      parent('p3', 'c4'),
      parent('s2', 'c4'),
      parent('p3', 'c5'),
    ]);

    expect(result.nodes.size).toBe(ids.length);
    expect(overlaps(result.nodes)).toBe(false);
  });

  it('should keep the children of two wives apart', () => {
    const first = ['a1', 'a2', 'a3', 'a4', 'a5'];
    const second = ['b1', 'b2', 'b3', 'b4'];
    const result = layout(
      ['grandpa', 'wife-a', 'wife-b', ...first, ...second],
      [
        partner('grandpa', 'wife-a'),
        partner('grandpa', 'wife-b'),
        ...first.flatMap((child) => [parent('grandpa', child), parent('wife-a', child)]),
        ...second.flatMap((child) => [parent('grandpa', child), parent('wife-b', child)]),
      ],
    );

    const x = (id: string) => result.nodes.get(id)!.x;
    const [left, right] = x('wife-a') < x('wife-b') ? [first, second] : [second, first];

    expect(x('grandpa')).toBeGreaterThan(Math.min(x('wife-a'), x('wife-b')));
    expect(x('grandpa')).toBeLessThan(Math.max(x('wife-a'), x('wife-b')));
    expect(Math.max(...left.map((id) => x(id)))).toBeLessThan(Math.min(...right.map((id) => x(id))));
    expect(overlaps(result.nodes)).toBe(false);
    expect(result.couples).toHaveLength(2);

    const buses = result.lines
      .filter((line) => line.kind === 'descent')
      .map((line) => {
        const [, from, y, to] = line.d.match(/M (\S+) (\S+) H (\S+)/)!.map(Number);
        return { from, to, y };
      });
    expect(buses).toHaveLength(2);
    const [one, two] = buses;
    expect(one.y !== two.y || one.to < two.from || two.to < one.from).toBe(true);
  });

  it('should move the whole family of an in-law to the right generation', () => {
    // me + wife; my parents and grandparents on one side, her parents with five more children on the other
    const wifeSiblings = ['ws1', 'ws2', 'ws3', 'ws4'];
    const uncles = ['u1', 'u2', 'u3'];
    const ids = ['gp1', 'gp2', 'dad', 'mom', 'me', 'wife', 'kid', 'ip1', 'ip2', ...wifeSiblings, ...uncles, 'nephew'];
    const result = layout(ids, [
      partner('gp1', 'gp2'),
      ...['mom', ...uncles].flatMap((child) => [parent('gp1', child), parent('gp2', child)]),
      partner('dad', 'mom'),
      parent('dad', 'me'),
      parent('mom', 'me'),
      partner('me', 'wife'),
      parent('me', 'kid'),
      parent('wife', 'kid'),
      partner('ip1', 'ip2'),
      ...['wife', ...wifeSiblings].flatMap((child) => [parent('ip1', child), parent('ip2', child)]),
      parent('ws1', 'nephew'),
    ]);
    const generation = (id: string) => result.nodes.get(id)!.generation;

    expect(generation('ip1')).toBe(generation('dad'));
    expect(generation('ip2')).toBe(generation('mom'));
    for (const sibling of wifeSiblings) {
      expect(generation(sibling)).toBe(generation('me'));
    }
    expect(generation('nephew')).toBe(generation('kid'));
    expect(generation('gp1')).toBe(generation('dad') - 1);
    expect(overlaps(result.nodes)).toBe(false);

    const x = (id: string) => result.nodes.get(id)!.x;
    const wifeFamily = ['wife', ...wifeSiblings].map((id) => x(id));
    const [wifeLeft, wifeRight] = [Math.min(...wifeFamily), Math.max(...wifeFamily)];
    expect(x('me') < wifeLeft || x('me') > wifeRight).toBe(true);
  });

  it('should survive inconsistent relations', () => {
    const result = layout(['a', 'b', 'c'], [parent('a', 'b'), parent('b', 'c'), partner('c', 'a')]);

    expect(result.nodes.size).toBe(3);
  });
});
