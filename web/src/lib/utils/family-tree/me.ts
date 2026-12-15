type NamedMember = { id: string; name: string };

const STORAGE_PREFIX = 'family-tree-me:';

const normalize = (value: string) =>
  value
    .normalize('NFKD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .trim()
    .toLocaleLowerCase()
    // ł does not decompose into l and a diacritic
    .replaceAll('ł', 'l');

const firstWord = (value: string) => normalize(value).split(/\s+/, 1)[0] ?? '';

// Guesses which member of the tree is the signed in user: a member with the user's full name, or else the only
// member whose first name is the user's first name.
export const guessMemberForUser = (members: NamedMember[], username: string): string | undefined => {
  const full = normalize(username);
  if (!full) {
    return undefined;
  }

  const exact = members.filter(({ name }) => normalize(name) === full);
  if (exact.length === 1) {
    return exact[0].id;
  }

  const first = firstWord(username);
  const byFirstName = members.filter(({ name }) => firstWord(name) === first);
  return byFirstName.length === 1 ? byFirstName[0].id : undefined;
};

export const loadMemberForUser = (userId: string): string | undefined => {
  try {
    return localStorage.getItem(STORAGE_PREFIX + userId) ?? undefined;
  } catch {
    return undefined;
  }
};

/** An empty string means the user said they are not in the tree, so no guess is made either. */
export const saveMemberForUser = (userId: string, memberId: string) => {
  try {
    localStorage.setItem(STORAGE_PREFIX + userId, memberId);
  } catch {
    // storage is unavailable, the guess is used instead
  }
};
