export interface OrganizationNode {
  readonly id: string;
  readonly parentOrganizationId: string | null;
  readonly name: string;
}

export interface OrganizationTreeNode extends OrganizationNode {
  readonly children: readonly OrganizationTreeNode[];
}

const sortByName = (left: OrganizationNode, right: OrganizationNode) =>
  left.name < right.name ? -1 : left.name > right.name ? 1 : 0;

export const buildOrganizationTree = (organizations: readonly OrganizationNode[]): OrganizationTreeNode[] => {
  const byId = new Map(organizations.map((organization) => [organization.id, organization]));
  const children = new Map<string, OrganizationNode[]>();
  const roots: OrganizationNode[] = [];
  const isCyclic = (organization: OrganizationNode): boolean => {
    const seen = new Set<string>();
    let current: OrganizationNode | undefined = organization;
    while (current.parentOrganizationId !== null) {
      if (seen.has(current.id)) return true;
      seen.add(current.id);
      current = byId.get(current.parentOrganizationId);
      if (current === undefined) return false;
    }
    return false;
  };
  for (const organization of organizations) {
    if (
      organization.parentOrganizationId === null ||
      !byId.has(organization.parentOrganizationId) ||
      isCyclic(organization)
    )
      roots.push(organization);
    else
      children.set(organization.parentOrganizationId, [
        ...(children.get(organization.parentOrganizationId) ?? []),
        organization,
      ]);
  }
  const build = (organization: OrganizationNode): OrganizationTreeNode => ({
    ...organization,
    children: (children.get(organization.id) ?? []).sort(sortByName).map(build),
  });
  return roots.sort(sortByName).map(build);
};

export const movableParentOptions = (
  organizations: readonly OrganizationNode[],
  organizationId: string,
): OrganizationNode[] => {
  const descendants = new Set<string>([organizationId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const organization of organizations) {
      if (
        organization.parentOrganizationId !== null &&
        descendants.has(organization.parentOrganizationId) &&
        !descendants.has(organization.id)
      ) {
        descendants.add(organization.id);
        changed = true;
      }
    }
  }
  return organizations.filter((organization) => !descendants.has(organization.id));
};
