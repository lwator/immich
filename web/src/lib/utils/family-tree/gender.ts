import { FamilyMemberGender } from '@immich/sdk';

const MALE_NAMES_ENDING_WITH_A = new Set([
  'barnaba',
  'bonawentura',
  'jarema',
  'kosma',
  'kuba',
  'zawisza',
  'boryna',
  'sasza',
  'misza',
  'grisza',
  'nikita',
  'luca',
  'andrea',
]);

const FEMALE_NAMES = new Set(['beatrycze', 'miriam', 'noemi', 'rut', 'ingrid', 'karmen', 'nel', 'abigail', 'dolores']);

export const guessGender = (name: string): FamilyMemberGender | undefined => {
  const first = name
    .trim()
    .split(/[\s/,(-]+/, 1)[0]
    ?.toLocaleLowerCase('pl');
  if (!first || first.length < 2) {
    return;
  }

  if (FEMALE_NAMES.has(first)) {
    return FamilyMemberGender.Female;
  }

  if (MALE_NAMES_ENDING_WITH_A.has(first)) {
    return FamilyMemberGender.Male;
  }

  return first.endsWith('a') ? FamilyMemberGender.Female : FamilyMemberGender.Male;
};

export const resolveGender = (member: { gender: FamilyMemberGender | null; name: string }) =>
  member.gender ?? guessGender(member.name) ?? null;
