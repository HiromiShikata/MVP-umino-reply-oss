import { expect, test } from '@playwright/test';
import { API_V1_ENDPOINTS, type EndpointDefinition } from '../../src/contract/v1/endpoints';
import { apiContext, apiJson, markNotRun, notRunIfNotImplemented, seedAccount, signIn, tenantList } from '../helpers';

const baseURL = process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808';
const granted = 'InquiryHandling';
const allPermissions = [
  'InquiryHandling',
  'CallRecordManagement',
  'KnowledgeManagement',
  'UserOrganizationManagement',
  'RoleManagement',
  'ResponseSettings',
  'AuditLogViewing',
] as const;
const tenantEndpoints = API_V1_ENDPOINTS.filter((endpoint) => endpoint.path.startsWith('/tenants/:tenantId'));
const pathFor = (endpoint: EndpointDefinition, tenantId: string): string =>
  `/api/v1${endpoint.path.replace(':tenantId', tenantId).replace(/:[A-Za-z]+/g, 'placeholder-resource')}`;
const staffTenantId = async (): Promise<{ api: Awaited<ReturnType<typeof apiContext>>; tenantId: string }> => {
  const api = await apiContext(baseURL);
  await signIn(api, await seedAccount('staff'));
  const tenant = (await tenantList(api))[0];
  if (!tenant) throw new Error('The product API returned no tenant for the staff account');
  return { api, tenantId: tenant.id };
};

for (const endpoint of tenantEndpoints) {
  if (endpoint.auth.kind !== 'permission') continue;
  const permission = endpoint.auth.permission;
  if (permission === granted) {
    test(`staff with ${granted} is not refused by ${endpoint.id}`, async () => {
      const { api, tenantId } = await staffTenantId();
      const response = await api.fetch(pathFor(endpoint, tenantId), {
        method: endpoint.method,
        data: endpoint.method === 'GET' ? undefined : {},
      });
      notRunIfNotImplemented(response.status(), `${endpoint.method} ${endpoint.path}`);
      expect(response.status(), `${endpoint.method} ${endpoint.path}`).not.toBe(403);
      await api.dispose();
    });
  } else {
    test(`staff without ${permission} gets 403 from ${endpoint.id}`, async () => {
      const { api, tenantId } = await staffTenantId();
      const response = await api.fetch(pathFor(endpoint, tenantId), {
        method: endpoint.method,
        data: endpoint.method === 'GET' ? undefined : {},
      });
      notRunIfNotImplemented(response.status(), `${endpoint.method} ${endpoint.path}`);
      expect(response.status(), `${endpoint.method} ${endpoint.path}`).toBe(403);
      await api.dispose();
    });
  }
}

const superAdminDeniedIds = ['inquiry.list', 'inquiry.read', 'call.list', 'call.read', 'call.recording.read'];
type OwnerRecordIds = { tenantId: string; inquiryId: string; callInquiryId: string };
const ownerRecordIds = async (): Promise<OwnerRecordIds> => {
  const owner = await apiContext(baseURL);
  await signIn(owner, await seedAccount('owner'));
  const tenant = (await tenantList(owner))[0];
  if (!tenant) throw new Error('The product API returned no tenant for the owner account');
  const inquiries = await apiJson<{ inquiries: Array<{ id: string }> }>(
    owner,
    'GET',
    `/api/v1/tenants/${tenant.id}/inquiries`,
  );
  const calls = await apiJson<{ calls: Array<{ inquiryId: string }> }>(
    owner,
    'GET',
    `/api/v1/tenants/${tenant.id}/calls`,
  );
  await owner.dispose();
  return {
    tenantId: tenant.id,
    inquiryId: inquiries.inquiries[0]?.id ?? markNotRun('the seeded tenant has no inquiry for the SuperAdmin checks'),
    callInquiryId: calls.calls[0]?.inquiryId ?? markNotRun('the seeded tenant has no call for the SuperAdmin checks'),
  };
};
const concretePath = (endpoint: EndpointDefinition, ids: OwnerRecordIds): string => {
  const inquiryId = endpoint.path.startsWith('/tenants/:tenantId/calls') ? ids.callInquiryId : ids.inquiryId;
  return `/api/v1${endpoint.path.replace(':tenantId', ids.tenantId).replace(':inquiryId', inquiryId)}`;
};
for (const id of superAdminDeniedIds) {
  const endpoint = tenantEndpoints.find((candidate) => candidate.id === id);
  if (!endpoint) throw new Error(`The contract has no endpoint ${id}`);
  test(`SuperAdmin gets 403 from ${id}`, async () => {
    const ids = await ownerRecordIds();
    const api = await apiContext(baseURL);
    await signIn(api, await seedAccount('superAdmin'));
    const response = await api.fetch(concretePath(endpoint, ids));
    notRunIfNotImplemented(response.status(), endpoint.path);
    expect(response.status(), endpoint.path).toBe(403);
    await api.dispose();
  });
}

test('permission removal refuses the very next request of the signed-in role user', async () => {
  const owner = await apiContext(baseURL);
  const staff = await apiContext(baseURL);
  let tenantId = '';
  let roleId = '';
  let originalRoleName = '';
  let originalPermissions: readonly string[] = [];
  try {
    await signIn(owner, await seedAccount('owner'));
    await signIn(staff, await seedAccount('staff'));
    const tenant = (await tenantList(owner))[0];
    if (!tenant) throw new Error('The product API returned no tenant for permission revocation');
    tenantId = tenant.id;
    const roles = await apiJson<{
      roles: Array<{ id: string; name: string; kind: 'owner' | 'custom'; permissions: string[] }>;
    }>(owner, 'GET', `/api/v1/tenants/${tenantId}/roles`);
    const role = roles.roles.find(
      (candidate) => candidate.kind === 'custom' && candidate.permissions.includes(granted),
    );
    if (!role) {
      markNotRun('the seeded tenant has no custom role with InquiryHandling');
      return;
    }
    roleId = role.id;
    originalRoleName = role.name;
    originalPermissions = role.permissions;
    const expandedPermissions = [...new Set([...role.permissions, ...allPermissions])];
    await apiJson(owner, 'PUT', `/api/v1/tenants/${tenantId}/roles/${roleId}`, {
      name: role.name,
      permissions: expandedPermissions,
    });
    for (const permission of allPermissions) {
      const endpoint = tenantEndpoints.find(
        (candidate) =>
          candidate.auth.kind === 'permission' &&
          candidate.auth.permission === permission &&
          candidate.method === 'GET',
      );
      if (!endpoint) throw new Error(`The contract has no GET endpoint for ${permission}`);
      const endpointPath = pathFor(endpoint, tenantId);
      const allowed = await staff.get(endpointPath);
      notRunIfNotImplemented(allowed.status(), endpoint.path);
      expect(allowed.status(), `${permission} must allow its endpoint`).not.toBe(403);
      await apiJson(owner, 'PUT', `/api/v1/tenants/${tenantId}/roles/${roleId}`, {
        name: role.name,
        permissions: expandedPermissions.filter((candidate) => candidate !== permission),
      });
      const refused = await staff.get(endpointPath);
      expect(refused.status(), `${permission} removal must refuse the next request`).toBe(403);
      await apiJson(owner, 'PUT', `/api/v1/tenants/${tenantId}/roles/${roleId}`, {
        name: role.name,
        permissions: expandedPermissions,
      });
    }
  } finally {
    if (tenantId && roleId) {
      await apiJson(owner, 'PUT', `/api/v1/tenants/${tenantId}/roles/${roleId}`, {
        name: originalRoleName,
        permissions: originalPermissions,
      }).catch(() => undefined);
    }
    await owner.dispose();
    await staff.dispose();
  }
});
