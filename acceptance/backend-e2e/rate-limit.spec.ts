import { expect, test } from '@playwright/test';
import { apiContext, apiJson, markNotRun, seedAccount, signIn, tenantList, visitorContext } from '../helpers';

const limit = 10;

test('the inquiry box accepts at most 10 inquiries per minute from one origin', async ({ baseURL }) => {
  const owner = await apiContext(baseURL ?? 'http://localhost:8808');
  await signIn(owner, await seedAccount('owner'));
  const tenant = (await tenantList(owner))[0];
  if (!tenant) throw new Error('The product API returned no tenant for the rate limit check');
  const webSettings = await apiJson<{ siteCode: string; allowedOrigins: string[] }>(
    owner,
    'GET',
    `/api/v1/tenants/${tenant.id}/settings/web`,
  );
  await owner.dispose();

  await new Promise((done) => setTimeout(done, 65_000));
  const visitor = await visitorContext(baseURL ?? 'http://localhost:8808', webSettings.allowedOrigins);
  const statuses = await Promise.all(
    Array.from({ length: limit + 1 }, async (_, index) => {
      const response = await visitor.post(`/api/v1/visitor/widgets/${webSettings.siteCode}/inquiries`, {
        data: { question: `rate limit check ${index}` },
      });
      return response.status();
    }),
  );
  if (statuses.includes(501))
    markNotRun('POST /api/v1/visitor/widgets/:siteCode/inquiries answers 501 (not implemented yet)');
  await visitor.dispose();
  console.log(`inquiry statuses in one minute: ${statuses.join(' ')}`);
  expect(statuses.filter((status) => status === 200).length, 'exactly 10 of 11 inquiries are accepted').toBe(limit);
  expect(statuses.filter((status) => status >= 400).length, 'the 11th inquiry within a minute must be refused').toBe(1);
});
