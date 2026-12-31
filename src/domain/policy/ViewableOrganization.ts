import type { Organization } from '../entity/organization/Organization';

export const expandWithDescendants = (
  organizations: readonly Organization[],
  rootOrganizationIds: readonly string[],
): string[] => {
  const childrenByParent = new Map<string, string[]>();
  for (const organization of organizations) {
    if (organization.parentOrganizationId === null) {
      continue;
    }
    const children = childrenByParent.get(organization.parentOrganizationId) ?? [];
    children.push(organization.id);
    childrenByParent.set(organization.parentOrganizationId, children);
  }
  const known = new Set(organizations.map((organization) => organization.id));
  const visited = new Set<string>();
  const stack = rootOrganizationIds.filter((id) => known.has(id));
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined || visited.has(current)) {
      continue;
    }
    visited.add(current);
    for (const child of childrenByParent.get(current) ?? []) {
      stack.push(child);
    }
  }
  return [...visited].sort();
};
