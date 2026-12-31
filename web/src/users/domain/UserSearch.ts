export const filterUsersByQuery = <T extends { readonly displayName: string; readonly email: string }>(
  users: readonly T[],
  query: string,
): T[] => {
  const normalized = query.trim().toLocaleLowerCase();
  return users.filter((user) => `${user.displayName} ${user.email}`.toLocaleLowerCase().includes(normalized));
};
