import { FamilyGraph, type FamilyGraphRelation } from '#lib/utils/family-tree/family-graph.ts';
import { KinshipCalculator, getKinshipLabel } from '#lib/utils/family-tree/kinship.ts';
import { FamilyMemberGender, FamilyRelationType } from '@immich/sdk';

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
const sibling = (fromMemberId: string, toMemberId: string): FamilyGraphRelation => ({
  fromMemberId,
  toMemberId,
  type: FamilyRelationType.Sibling,
});

const ids = [
  'grandpa',
  'grandma',
  'dad',
  'mom',
  'uncle',
  'aunt-in-law',
  'me',
  'wife',
  'sister',
  'cousin',
  'son',
  'daughter-in-law',
  'grandson',
  'father-in-law',
  'brother-in-law',
  'stepson',
  'half-brother',
  'dads-ex',
  'cousins-son',
];

const relations = [
  partner('grandpa', 'grandma'),
  parent('grandpa', 'dad'),
  parent('grandma', 'dad'),
  parent('grandpa', 'uncle'),
  parent('grandma', 'uncle'),
  partner('dad', 'mom'),
  partner('uncle', 'aunt-in-law'),
  parent('dad', 'me'),
  parent('mom', 'me'),
  parent('dad', 'sister'),
  parent('mom', 'sister'),
  parent('uncle', 'cousin'),
  parent('aunt-in-law', 'cousin'),
  parent('cousin', 'cousins-son'),
  partner('me', 'wife'),
  parent('me', 'son'),
  parent('wife', 'son'),
  partner('son', 'daughter-in-law'),
  parent('son', 'grandson'),
  parent('father-in-law', 'wife'),
  sibling('wife', 'brother-in-law'),
  parent('wife', 'stepson'),
  parent('dad', 'half-brother'),
  parent('dads-ex', 'half-brother'),
  partner('dad', 'dads-ex'),
];

const calculator = new KinshipCalculator(
  new FamilyGraph(
    ids.map((id) => ({ id })),
    relations,
  ),
);

const labelOf = (from: string, to: string) => {
  const kinship = calculator.get(from, to);
  return kinship ? getKinshipLabel(kinship, FamilyMemberGender.Male) : undefined;
};

describe('KinshipCalculator', () => {
  it.each([
    ['dad', 'family_relation_parent', {}],
    ['grandpa', 'family_relation_grandparent', {}],
    ['son', 'family_relation_child', {}],
    ['grandson', 'family_relation_grandchild', {}],
    ['sister', 'family_relation_sibling', {}],
    ['half-brother', 'family_relation_half_sibling', {}],
    ['uncle', 'family_relation_uncle', {}],
    ['cousin', 'family_relation_cousin', { degree: 1, removed: 0, older: 'no' }],
    ['cousins-son', 'family_relation_cousin', { degree: 1, removed: 1, older: 'no' }],
    ['wife', 'family_relation_partner', {}],
    ['father-in-law', 'family_relation_parent_in_law', {}],
    ['brother-in-law', 'family_relation_sibling_in_law', {}],
    ['daughter-in-law', 'family_relation_child_in_law', {}],
    ['stepson', 'family_relation_step_child', {}],
    ['aunt-in-law', 'family_relation_uncle', {}],
    ['dads-ex', 'family_relation_step_parent', {}],
  ])('should describe %s', (other, key, values) => {
    expect(labelOf('me', other)).toMatchObject({ key, values: { ...values, gender: FamilyMemberGender.Male } });
  });

  it('should mark a cousin of an older generation', () => {
    expect(labelOf('cousins-son', 'me')).toMatchObject({
      key: 'family_relation_cousin',
      values: { degree: 1, removed: 1, older: 'yes' },
    });
  });

  it('should count generations above grandparents', () => {
    expect(labelOf('son', 'grandpa')).toMatchObject({
      key: 'family_relation_great_grandparent',
      values: { greats: 1, gender: FamilyMemberGender.Male },
    });
  });

  it('should treat siblings without known parents as siblings', () => {
    const graph = new FamilyGraph([{ id: 'a' }, { id: 'b' }, { id: 'c' }], [sibling('a', 'b'), parent('b', 'c')]);
    const kinship = new KinshipCalculator(graph);

    expect(kinship.get('a', 'b')).toMatchObject({ kind: 'blood', up: 1, down: 1, half: false });
    expect(kinship.get('a', 'c')).toMatchObject({ kind: 'blood', up: 1, down: 2, half: false, sibling: 'b' });
  });

  it('should pass the gender of the sibling for nephews and grandnephews', () => {
    const graph = new FamilyGraph(
      ['mom', 'me', 'brother', 'sister', 'brothers-son', 'sisters-daughter', 'sisters-grandson', 'wife'].map((id) => ({
        id,
      })),
      [
        parent('mom', 'me'),
        parent('mom', 'brother'),
        parent('mom', 'sister'),
        parent('brother', 'brothers-son'),
        parent('sister', 'sisters-daughter'),
        parent('sisters-daughter', 'sisters-grandson'),
        partner('me', 'wife'),
      ],
    );
    const kinship = new KinshipCalculator(graph);
    const genders: Record<string, FamilyMemberGender> = {
      brother: FamilyMemberGender.Male,
      sister: FamilyMemberGender.Female,
    };
    const label = (from: string, to: string) =>
      getKinshipLabel(kinship.get(from, to)!, FamilyMemberGender.Male, (id) => genders[id]);

    expect(label('me', 'brothers-son')).toMatchObject({
      key: 'family_relation_nephew',
      values: { sibling: FamilyMemberGender.Male },
    });
    expect(label('me', 'sisters-daughter')).toMatchObject({
      key: 'family_relation_nephew',
      values: { sibling: FamilyMemberGender.Female },
    });
    expect(label('me', 'sisters-grandson')).toMatchObject({
      key: 'family_relation_grand_nephew',
      values: { sibling: FamilyMemberGender.Female },
    });
    expect(label('wife', 'brothers-son')).toMatchObject({
      key: 'family_relation_nephew',
      values: { sibling: FamilyMemberGender.Male },
    });
    expect(label('me', 'brother').values.sibling).toBe('other');

    const withPartner = new FamilyGraph(
      ['mom', 'me', 'sister', 'niece', 'nieces-husband'].map((id) => ({ id })),
      [parent('mom', 'me'), parent('mom', 'sister'), parent('sister', 'niece'), partner('niece', 'nieces-husband')],
    );
    const inLaw = new KinshipCalculator(withPartner).get('me', 'nieces-husband')!;
    expect(
      getKinshipLabel(inLaw, FamilyMemberGender.Male, (id) =>
        id === 'niece' ? FamilyMemberGender.Female : genders[id],
      ),
    ).toEqual({
      key: 'family_relation_nephew_in_law',
      values: {
        gender: FamilyMemberGender.Male,
        sibling: FamilyMemberGender.Female,
        relative: FamilyMemberGender.Female,
      },
    });
  });

  it('should return nothing for unrelated people', () => {
    const graph = new FamilyGraph([{ id: 'a' }, { id: 'b' }], []);

    expect(new KinshipCalculator(graph).get('a', 'b')).toBeUndefined();
  });

  it('should fall back to an unknown gender', () => {
    const kinship = calculator.get('me', 'dad')!;

    expect(getKinshipLabel(kinship, null).values.gender).toBe('other');
  });
});
