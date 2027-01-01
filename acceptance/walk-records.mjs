import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const requestJson = async (baseURL, cookie, method, path, body) => {
  const response = await fetch(`${baseURL}${path}`, {
    method,
    headers: { cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${method} ${path} answered ${response.status}`);
  return response.json();
};

const signIn = async (baseURL, accountFile) => {
  const account = JSON.parse(await readFile(accountFile, 'utf8'));
  const response = await fetch(`${baseURL}/api/v1/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: account.owner.email, password: account.owner.password }),
  });
  if (!response.ok) throw new Error(`owner sign-in answered ${response.status}`);
  const cookie = response.headers.get('set-cookie')?.split(';', 1)[0];
  if (!cookie) throw new Error('owner sign-in returned no session cookie');
  return cookie;
};

const createVisitorInquiry = async (baseURL, cookie, tenantId) => {
  const settings = await requestJson(baseURL, cookie, 'GET', `/api/v1/tenants/${tenantId}/settings/web`);
  const origin = settings.allowedOrigins?.[0];
  if (!origin) throw new Error('the seeded tenant allows no visitor origin');
  const response = await fetch(`${baseURL}/api/v1/visitor/widgets/${settings.siteCode}/inquiries`, {
    method: 'POST',
    headers: { 'x-parent-origin': origin, 'content-type': 'application/json' },
    body: JSON.stringify({ question: '受付記録表示確認の問い合わせです。' }),
  });
  if (!response.ok) throw new Error(`visitor inquiry answered ${response.status}`);
  const events = (await response.text()).split(/\r?\n\r?\n/).flatMap((block) =>
    block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => JSON.parse(line.slice(5).trim())),
  );
  return events.find((event) => typeof event.inquiryId === 'string')?.inquiryId;
};

const existingOrganization = async (baseURL, cookie, tenantId) => {
  const result = await requestJson(baseURL, cookie, 'GET', `/api/v1/tenants/${tenantId}/organizations`);
  const organizationId = result.organizations?.[0]?.id;
  if (!organizationId) throw new Error('the seeded tenant has no organization for the knowledge document');
  return organizationId;
};

export const walkRecords = async ({ baseURL, seedAccountsFile, phoneSimulator, fakeRealtimeLog }) => {
  const cookie = await signIn(baseURL, seedAccountsFile);
  const session = await requestJson(baseURL, cookie, 'GET', '/api/v1/session');
  const tenantId = session.user?.tenantId;
  if (!tenantId) throw new Error('the owner session carries no tenant id');
  const inquiryId = await createVisitorInquiry(baseURL, cookie, tenantId);
  const organizationId = await existingOrganization(baseURL, cookie, tenantId);
  const users = await requestJson(baseURL, cookie, 'GET', `/api/v1/tenants/${tenantId}/users`);
  const accounts = JSON.parse(await readFile(seedAccountsFile, 'utf8'));
  const staff = users.users?.find((user) => user.email === accounts.staff.email);
  if (!staff) throw new Error('the seeded staff user is absent from the user list');
  const staffDetail = await requestJson(baseURL, cookie, 'GET', `/api/v1/tenants/${tenantId}/users/${staff.id}`);
  const organizations = await requestJson(baseURL, cookie, 'GET', `/api/v1/tenants/${tenantId}/organizations`);
  const hiddenOrganizationId = organizations.organizations?.find(
    (organization) => !staffDetail.viewableOrganizationIds.includes(organization.id),
  )?.id;
  if (!hiddenOrganizationId) throw new Error('the seeded staff user can view every organization');
  const document = await requestJson(baseURL, cookie, 'POST', `/api/v1/tenants/${tenantId}/knowledge-documents`, {
    title: '受付記録表示確認',
    body: 'これは一覧表示の確認用の下書き文書です。',
    organizationId,
    sourceUrl: null,
  });
  if (phoneSimulator) {
    process.env.ACCEPTANCE_BASE_URL = baseURL;
    process.env.ACCEPTANCE_SEED_ACCOUNTS_FILE = seedAccountsFile;
    process.env.FAKE_REALTIME_LOG = fakeRealtimeLog;
    process.env.SIMULATOR_TWILIO_TOKEN ??= 'local-dummy-twilio-token';
    const loaded = await import(pathToFileURL(phoneSimulator).href);
    if (!loaded.simulator?.place) throw new Error('the phone simulator module must export simulator.place');
    await loaded.simulator.place({
      recordingConsent: 'accept',
      transcriptConsent: 'accept',
      questions: ['受付記録表示確認の電話です。'],
    });
  }
  return { inquiryId, organizationId, hiddenOrganizationId, knowledgeDocumentId: document.id };
};
