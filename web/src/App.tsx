import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AccountPage } from './account';
import { AdminTenantDetailPage } from './admin-tenant-detail';
import { AdminTenantsPage } from './admin-tenants';
import { AuditLogsPage } from './audit-logs';
import { CallDetailPage } from './call';
import { CallerCompaniesPage } from './caller-companies';
import { CallsPage } from './calls';
import { IndustriesPage } from './industries';
import { InquiryListPage } from './inquiries';
import { InquiryDetailPage } from './inquiry-detail';
import { InvitationPage } from './invitation';
import { KnowledgePage } from './knowledge';
import { KnowledgeEditPage } from './knowledge-edit';
import { LoginPage } from './login';
import { NotYetPage } from './not-yet';
import { OrganizationsPage } from './organizations';
import { OrganizationsImportPage } from './organizations-import';
import { RoleNewPage } from './role-new';
import { RolesPage } from './roles';
import { BotSettingsPage } from './settings-bot';
import { PhoneSettingsPage } from './settings-phone';
import { TenantSettingsPage } from './settings-tenant';
import { WebSettingsPage } from './settings-web';
import { useInquiryServiceRelease } from './shared/release/useInquiryServiceRelease';
import { AppShell } from './shell';
import { UserDetailPage } from './user-detail';
import { UsersPage } from './users';
import { UsersImportPage } from './users-import';
import { WidgetEmbedPage, WidgetPage } from './widget';

const ReleasedRoutes = ({ phoneReceptionReleased }: { readonly phoneReceptionReleased: boolean }) => (
  <Routes>
    <Route path="/login" element={<LoginPage enableGoogleSignIn />} />
    <Route path="/w/:siteCode" element={<WidgetPage />} />
    <Route path="/w/:siteCode/embed" element={<WidgetEmbedPage />} />
    <Route path="/invitations/:invitationToken" element={<InvitationPage />} />
    <Route element={<AppShell phoneReceptionReleased={phoneReceptionReleased} />}>
      <Route path="/account" element={<AccountPage />} />
      <Route path="/inquiries" element={<InquiryListPage />} />
      <Route path="/inquiries/:inquiryId" element={<InquiryDetailPage />} />
      <Route path="/calls" element={<CallsPage />} />
      <Route path="/calls/:inquiryId" element={<CallDetailPage />} />
      <Route path="/users" element={<UsersPage />} />
      <Route path="/users/import" element={<UsersImportPage />} />
      <Route path="/users/:userId" element={<UserDetailPage />} />
      <Route path="/knowledge" element={<KnowledgePage />} />
      <Route path="/knowledge/new" element={<KnowledgeEditPage phoneReceptionReleased={phoneReceptionReleased} />} />
      <Route
        path="/knowledge/:knowledgeDocumentId"
        element={<KnowledgeEditPage phoneReceptionReleased={phoneReceptionReleased} />}
      />
      <Route path="/caller-companies" element={phoneReceptionReleased ? <CallerCompaniesPage /> : <NotYetPage />} />
      <Route path="/industries" element={phoneReceptionReleased ? <IndustriesPage /> : <NotYetPage />} />
      <Route path="/settings/tenant" element={<TenantSettingsPage />} />
      <Route path="/settings/bot" element={<BotSettingsPage />} />
      <Route path="/settings/web" element={<WebSettingsPage />} />
      <Route path="/settings/phone" element={<PhoneSettingsPage />} />
      <Route path="/organizations" element={<OrganizationsPage />} />
      <Route path="/organizations/import" element={<OrganizationsImportPage />} />
      <Route path="/roles" element={<RolesPage />} />
      <Route path="/roles/new" element={<RoleNewPage />} />
      <Route path="/roles/:roleId" element={<RoleNewPage />} />
      <Route path="/audit-logs" element={<AuditLogsPage />} />
      <Route path="/admin/tenants" element={<AdminTenantsPage />} />
      <Route path="/admin/tenants/:tenantId" element={<AdminTenantDetailPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>
);

const UnreleasedRoutes = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<AppShell tenantAdministrationEnabled={false} restrictSuperAdminTenantScreens={false} />}>
      <Route path="/account" element={<AccountPage />} />
      <Route path="/inquiries" element={<NotYetPage />} />
      <Route path="/calls" element={<NotYetPage />} />
      <Route path="/knowledge" element={<NotYetPage />} />
      <Route path="/caller-companies" element={<NotYetPage />} />
      <Route path="/industries" element={<NotYetPage />} />
      <Route path="/users" element={<NotYetPage />} />
      <Route path="/organizations" element={<NotYetPage />} />
      <Route path="/roles" element={<NotYetPage />} />
      <Route path="/audit-logs" element={<NotYetPage />} />
      <Route path="/settings/*" element={<NotYetPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>
);

export const App = () => {
  const release = useInquiryServiceRelease();
  return (
    <BrowserRouter>
      {release.status === 'loading' ? null : release.status === 'failed' ? (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
          <h1 className="text-xl font-bold">サービスの状態を読み込めませんでした</h1>
          <button className="rounded-lg bg-primary px-4 py-2 text-on-primary" type="button" onClick={release.retry}>
            再試行
          </button>
        </div>
      ) : release.inquiryServiceState === 'released' ? (
        <ReleasedRoutes phoneReceptionReleased={release.phoneReceptionState === 'released'} />
      ) : (
        <UnreleasedRoutes />
      )}
    </BrowserRouter>
  );
};
