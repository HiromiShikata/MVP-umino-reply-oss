import { expect, test } from '@playwright/test';
import { apiContext, apiJson, markNotRun, seedAccount, signIn } from '../helpers';
import { writeLocalDatabase } from '../local-database';

const baseURL = process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808';

test('a staff account cannot read an inquiry outside its viewable organizations', async () => {
  const owner = await apiContext(baseURL);
  const staff = await apiContext(baseURL);
  let original:
    | {
        roleId: string;
        status: 'active' | 'suspended';
        organizationIds: readonly string[];
        viewableOrganizationIds: readonly string[];
      }
    | undefined;
  let staffUserId = '';
  try {
    const staffAccount = await seedAccount('staff');
    await signIn(owner, await seedAccount('owner'));
    await signIn(staff, staffAccount);
    const { user } = await apiJson<{ user: { tenantId: string | null } }>(owner, 'GET', '/api/v1/session');
    if (!user.tenantId) throw new Error('the owner session carries no tenant id');
    const organizations = await apiJson<{ organizations: Array<{ id: string }> }>(
      owner,
      'GET',
      `/api/v1/tenants/${user.tenantId}/organizations`,
    );
    const organization = organizations.organizations[0];
    if (!organization) {
      markNotRun('the run has no organization');
      return;
    }
    const ownerSearch = await apiJson<{ inquiries: Array<{ id: string }> }>(
      owner,
      'GET',
      `/api/v1/tenants/${user.tenantId}/inquiries?q=受付記録表示確認の問い合わせです。`,
    );
    const inquiry = ownerSearch.inquiries[0];
    expect(inquiry, 'owner search finds the inquiry').toBeDefined();
    if (!inquiry) throw new Error('owner search did not return the inquiry');
    const staffList = await apiJson<{ inquiries: Array<{ id: string }> }>(
      staff,
      'GET',
      `/api/v1/tenants/${user.tenantId}/inquiries?q=受付記録表示確認の問い合わせです。`,
    );
    const users = await apiJson<{
      users: Array<{ id: string; email: string; roleId: string; status: 'active' | 'suspended' }>;
    }>(owner, 'GET', `/api/v1/tenants/${user.tenantId}/users`);
    const staffUser = users.users.find((candidate) => candidate.email === staffAccount.email);
    if (!staffUser) throw new Error('the seeded staff user is absent from the user list');
    staffUserId = staffUser.id;
    const detail = await apiJson<{
      user: { roleId: string; status: 'active' | 'suspended' };
      organizationIds: readonly string[];
      viewableOrganizationIds: readonly string[];
    }>(owner, 'GET', `/api/v1/tenants/${user.tenantId}/users/${staffUser.id}`);
    original = {
      roleId: detail.user.roleId,
      status: detail.user.status,
      organizationIds: detail.organizationIds,
      viewableOrganizationIds: detail.viewableOrganizationIds,
    };
    const hiddenOrganization = organizations.organizations.find(
      (candidate) => !detail.viewableOrganizationIds.includes(candidate.id),
    );
    if (!hiddenOrganization) throw new Error('the seeded staff user can view every organization');
    writeLocalDatabase(
      `UPDATE inquiries SET organization_id = '${hiddenOrganization.id.replaceAll("'", "''")}' WHERE id = '${inquiry.id.replaceAll("'", "''")}'`,
    );
    await apiJson(owner, 'PUT', `/api/v1/tenants/${user.tenantId}/users/${staffUser.id}`, {
      ...original,
      viewableOrganizationIds: original.viewableOrganizationIds,
    });
    const response = await staff.get(`/api/v1/tenants/${user.tenantId}/inquiries/${inquiry.id}`);
    expect([403, 404]).toContain(response.status());
    expect(
      staffList.inquiries.some((candidate) => candidate.id === inquiry.id),
      'staff search hides the inquiry',
    ).toBe(false);
  } finally {
    if (original && staffUserId) {
      const { user } = await apiJson<{ user: { tenantId: string | null } }>(owner, 'GET', '/api/v1/session');
      if (user.tenantId) await apiJson(owner, 'PUT', `/api/v1/tenants/${user.tenantId}/users/${staffUserId}`, original);
    }
    await owner.dispose();
    await staff.dispose();
  }
});
