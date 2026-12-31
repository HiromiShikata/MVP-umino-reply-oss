import { describe, expect, it } from 'vitest';
import { filterUsersByQuery } from './UserSearch';

const users = [
  { displayName: 'Taro Yamada', email: 'Taro@example.com' },
  { displayName: 'ミナト・カイ', email: 'hanako@example.com' },
];

describe('filterUsersByQuery', () => {
  it.each([
    ['empty query', '', users],
    ['display name case-insensitive', 'TARO YAMADA', [users[0]]],
    ['email case-insensitive', 'TARO@EXAMPLE', [users[0]]],
    ['no match', 'nobody', []],
    ['trimmed full-width spaces', '　 Hanako@example.com　', [users[1]]],
  ])('returns expected users for %s', (_name, query, expected) => {
    expect(filterUsersByQuery(users, query)).toEqual(expected);
  });
});
