import { guessGender, resolveGender } from '#lib/utils/family-tree/gender.ts';
import { FamilyMemberGender } from '@immich/sdk';

describe('guessGender', () => {
  it.each([
    ['Gabrysia', FamilyMemberGender.Female],
    ['Hania/Asia', FamilyMemberGender.Female],
    ['Cesia', FamilyMemberGender.Female],
    ['Łukasz', FamilyMemberGender.Male],
    ['Staszek', FamilyMemberGender.Male],
    ['Albin', FamilyMemberGender.Male],
    ['Kuba', FamilyMemberGender.Male],
    ['Jan Kowalski', FamilyMemberGender.Male],
    ['Anna Nowak', FamilyMemberGender.Female],
    ['Miriam', FamilyMemberGender.Female],
  ])('should guess %s', (name, gender) => {
    expect(guessGender(name)).toBe(gender);
  });

  it('should not guess without a name', () => {
    expect(guessGender('')).toBeUndefined();
  });

  it('should prefer the stored gender', () => {
    expect(resolveGender({ name: 'Kuba', gender: FamilyMemberGender.Female })).toBe(FamilyMemberGender.Female);
    expect(resolveGender({ name: 'Ela', gender: null })).toBe(FamilyMemberGender.Female);
  });
});
