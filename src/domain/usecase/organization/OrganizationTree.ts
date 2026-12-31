import type { Organization } from '../../entity/organization/Organization';
export interface OrganizationTreeNode {
  readonly id: string;
  readonly name: string;
  readonly children: OrganizationTreeNode[];
}
export const buildOrganizationTree = (items: readonly Organization[]): OrganizationTreeNode[] => {
  const nodes = new Map(items.map((x) => [x.id, { id: x.id, name: x.name, children: [] } as OrganizationTreeNode]));
  const roots: OrganizationTreeNode[] = [];
  for (const item of items) {
    const node = nodes.get(item.id);
    if (node === undefined) continue;
    const parent = item.parentOrganizationId ? nodes.get(item.parentOrganizationId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
};
