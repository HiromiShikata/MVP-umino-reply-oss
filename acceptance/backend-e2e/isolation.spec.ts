import { expect, test } from '@playwright/test';
import { API_V1_ENDPOINTS, type EndpointDefinition } from '../../src/contract/v1/endpoints';
import { apiContext, notRunIfNotImplemented, seedAccount, signIn, tenantList } from '../helpers';

const baseURL = process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808';
const otherTenantId = 'tenant-other-isolation';
const ownerResourceIds: Record<string, string> = {
  inquiryId: 'isolation-other-web-inquiry',
  messageId: 'isolation-other-message',
  knowledgeDocumentId: 'isolation-other-knowledge',
  userId: 'isolation-other-user',
  invitationId: 'isolation-other-invitation',
  organizationId: 'isolation-other-organization',
  roleId: 'isolation-other-role',
  directoryImportId: 'isolation-other-directory-import',
};
const tenantScopedEndpoints = API_V1_ENDPOINTS.filter((endpoint) => endpoint.path.startsWith('/tenants/:tenantId'));
const pathFor = (endpoint: EndpointDefinition, tenantId: string): string =>
  `/api/v1${endpoint.path.replace(/:[A-Za-z]+/g, (parameter) => (parameter === ':tenantId' ? tenantId : (ownerResourceIds[parameter.slice(1)] ?? 'missing-resource-id')))}`;
const requestBodyFor = (endpoint: EndpointDefinition): unknown => {
  switch (endpoint.id) {
    case 'inquiry.message.reply':
      return { body: 'Isolation reply' };
    case 'inquiry.handoff.update':
      return { status: 'waiting' };
    case 'inquiry.message.errorReport':
      return { reason: 'Isolation report' };
    case 'inquiry.assignee.update':
      return { assigneeUserId: null };
    case 'knowledge.create':
    case 'knowledge.update':
      return { title: 'Isolation knowledge', body: 'Isolation body', organizationId: null, sourceUrl: null };
    case 'settings.tenant.update':
      return { companyName: 'Isolation company', recordingRetentionDays: 30, transcriptRetentionDays: 90 };
    case 'settings.bot.update':
      return {
        botName: 'Isolation bot',
        companyName: 'Isolation company',
        iconDataUrl: null,
        accentColor: '#112233',
        firstGreeting: 'Hello',
      };
    case 'settings.web.update':
      return { siteCode: 'isolation-site', allowedOrigins: [], acceptingState: 'accepting' };
    case 'settings.phone.update':
      return {
        phoneNumbers: [],
        receptionStartTime: '09:00',
        receptionEndTime: '18:00',
        greetingText: '',
        recordingConsentText: '',
        transcriptConsentText: '',
        outOfHoursGuidance: '',
        handoffDestination: null,
      };
    case 'user.update':
      return { roleId: ownerResourceIds.roleId, status: 'active', organizationIds: [], viewableOrganizationIds: [] };
    case 'invitation.create':
      return { email: 'isolation@example.invalid', roleId: ownerResourceIds.roleId };
    case 'directoryImport.users.validate':
    case 'directoryImport.users.apply':
    case 'directoryImport.organizations.validate':
    case 'directoryImport.organizations.apply':
      return { csvText: '' };
    case 'role.create':
    case 'role.update':
      return { name: 'Isolation role', permissions: ['InquiryHandling'] };
    case 'organization.create':
    case 'organization.update':
      return { name: 'Isolation organization', parentOrganizationId: null };
    default:
      return undefined;
  }
};
const assertNotImplementedOr404 = (status: number, endpoint: EndpointDefinition) => {
  notRunIfNotImplemented(status, `${endpoint.method} ${endpoint.path}`);
  expect(status, `${endpoint.method} ${endpoint.path}`).toBe(404);
};

for (const endpoint of tenantScopedEndpoints) {
  test(`${endpoint.id} answers exactly 404 for real resources of another tenant`, async () => {
    const owner = await apiContext(baseURL);
    await signIn(owner, await seedAccount('owner'));
    const tenant = (await tenantList(owner))[0];
    if (!tenant) throw new Error('The product API returned no tenant for the isolation test');
    const paths = [pathFor(endpoint, otherTenantId)];
    if (Object.keys(ownerResourceIds).some((parameter) => endpoint.path.includes(`:${parameter}`)))
      paths.push(pathFor(endpoint, tenant.id));
    for (const path of paths) {
      const response = await owner.fetch(path, {
        method: endpoint.method,
        data: endpoint.method === 'GET' ? undefined : requestBodyFor(endpoint),
      });
      assertNotImplementedOr404(response.status(), endpoint);
    }
    await owner.dispose();
  });
}
