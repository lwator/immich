import { guessMemberForUser } from '#lib/utils/family-tree/me.ts';

describe('guessMemberForUser', () => {
  const members = [
    { id: '1', name: 'Żaneta' },
    { id: '2', name: 'Anna ' },
    { id: '3', name: 'Anna' },
    { id: '4', name: 'Jan Kowalski' },
    { id: '5', name: 'Jan' },
    { id: '6', name: 'Łucja' },
  ];

  it('should match the first name, ignoring case and diacritics', () => {
    expect(guessMemberForUser(members, 'Żaneta Nowak')).toBe('1');
    expect(guessMemberForUser(members, 'zaneta')).toBe('1');
    expect(guessMemberForUser(members, 'Lucja')).toBe('6');
  });

  it('should prefer the full name', () => {
    expect(guessMemberForUser(members, 'Jan Kowalski')).toBe('4');
  });

  it('should not guess when the first name is ambiguous or missing', () => {
    expect(guessMemberForUser(members, 'Anna Nowak')).toBeUndefined();
    expect(guessMemberForUser(members, 'Zbigniew')).toBeUndefined();
    expect(guessMemberForUser(members, '')).toBeUndefined();
  });
});
