import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiSessionUser } from '../../../src/contract/v1/dto';
import { AccountPage } from '../account';
import { AdminTenantDetailPage } from '../admin-tenant-detail';
import { AdminTenantsPage } from '../admin-tenants';
import { AuditLogsPage } from '../audit-logs';
import { CallDetailPage } from '../call';
import { CallsPage } from '../calls';
import { InquiryListPage } from '../inquiries';
import { InquiryDetailPage } from '../inquiry-detail';
import { KnowledgePage } from '../knowledge';
import { KnowledgeEditPage } from '../knowledge-edit';
import { OrganizationsPage } from '../organizations';
import { OrganizationsImportPage } from '../organizations-import';
import { RoleNewPage } from '../role-new';
import { RolesPage } from '../roles';
import { BotSettingsPage } from '../settings-bot';
import { PhoneSettingsPage } from '../settings-phone';
import { TenantSettingsPage } from '../settings-tenant';
import { WebSettingsPage } from '../settings-web';
import { UserDetailPage } from '../user-detail';
import { UsersPage } from '../users';
import { UsersImportPage } from '../users-import';
import { AppShell } from '.';

const refusal = 'この操作をする権限がありません。';
const superAdmin: ApiSessionUser = {
  id: 'user',
  email: 'user@example.test',
  displayName: '利用者',
  roleKind: 'superAdmin',
  roleName: 'SuperAdmin',
  tenantId: null,
  tenantName: null,
  permissions: [],
};
const owner: ApiSessionUser = {
  ...superAdmin,
  roleKind: 'owner',
  roleName: 'Owner',
  tenantId: 'tenant',
  tenantName: 'テナント',
};

const tenantRoutes = [
  ['/inquiries', InquiryListPage],
  ['/inquiries/inquiry', InquiryDetailPage],
  ['/calls', CallsPage],
  ['/calls/inquiry', CallDetailPage],
  ['/users', UsersPage],
  ['/users/import', UsersImportPage],
  ['/users/user', UserDetailPage],
  ['/knowledge', KnowledgePage],
  ['/knowledge/new', KnowledgeEditPage],
  ['/knowledge/document', KnowledgeEditPage],
  ['/settings/tenant', TenantSettingsPage],
  ['/settings/bot', BotSettingsPage],
  ['/settings/web', WebSettingsPage],
  ['/settings/phone', PhoneSettingsPage],
  ['/organizations', OrganizationsPage],
  ['/organizations/import', OrganizationsImportPage],
  ['/roles', RolesPage],
  ['/roles/new', RoleNewPage],
  ['/roles/role', RoleNewPage],
  ['/audit-logs', AuditLogsPage],
] as const;
const operatorRoutes = [
  ['/account', AccountPage],
  ['/admin/tenants', AdminTenantsPage],
  ['/admin/tenants/tenant', AdminTenantDetailPage],
] as const;

const response = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

const renderShellRoute = (path: string, user: ApiSessionUser) => {
  const fetch = vi.fn((input: RequestInfo | URL) =>
    String(input).includes('/api/v1/session')
      ? response({ user })
      : response({ error: { code: 'not_found', message: '見つかりません。' } }, 404),
  );
  vi.stubGlobal('fetch', fetch);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          {[...tenantRoutes, ...operatorRoutes].map(([route, RoutePage]) => (
            <Route key={route} path={route} element={<RoutePage />} />
          ))}
        </Route>
      </Routes>
    </MemoryRouter>,
  );
};

describe('tenant screen access at the application shell', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(tenantRoutes)('refuses a SuperAdmin on %s before the page loads', async (path) => {
    renderShellRoute(path, superAdmin);
    const main = await screen.findByRole('main');
    expect(within(main).getByText(refusal)).toBeTruthy();
    expect(within(main).queryByText('読み込んでいます。')).toBeNull();
    expect(within(main).queryAllByRole('button')).toHaveLength(0);
  });

  it.each(tenantRoutes)('does not request a tenant resource for a SuperAdmin on %s', async (path) => {
    renderShellRoute(path, superAdmin);
    await screen.findByText(refusal);
    const fetch = vi.mocked(globalThis.fetch);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toContain('/api/v1/session');
  });

  it.each(operatorRoutes)('keeps the SuperAdmin route available at %s', async (path) => {
    renderShellRoute(path, superAdmin);
    expect(await screen.findByRole('main')).not.toHaveTextContent(refusal);
  });

  it('keeps tenant screens available to an Owner', async () => {
    renderShellRoute('/audit-logs', owner);
    expect(await screen.findByRole('main')).not.toHaveTextContent(refusal);
  });
});
