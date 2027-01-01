import { expect, test } from '@playwright/test';
import { apiContext, markNotRun, notRunIfNotImplemented, seedAccount, signIn, tenantList } from '../helpers';

const mutatingMethods = ['PUT', 'PATCH', 'DELETE'] as const;

const entriesOf = (body: unknown): Array<{ id: string }> => {
  if (typeof body !== 'object' || body === null) throw new Error('the audit log list is not an object');
  const array = Object.values(body).find((value) => Array.isArray(value));
  if (!array) throw new Error('the audit log list has no array of entries');
  return array as Array<{ id: string }>;
};

test('the audit log only grows: stored entries cannot be changed or removed through the API', async ({ baseURL }) => {
  const api = await apiContext(baseURL ?? 'http://localhost:8808');
  await signIn(api, await seedAccount('owner'));
  const tenant = (await tenantList(api))[0];
  if (!tenant) throw new Error('The product API returned no tenant for audit log checks');
  const listPath = `/api/v1/tenants/${tenant.id}/audit-logs`;

  const listResponse = await api.get(listPath);
  notRunIfNotImplemented(listResponse.status(), `GET ${listPath}`);
  expect(listResponse.status()).toBe(200);
  const before = entriesOf(await listResponse.json());
  if (before.length === 0) markNotRun('the seeded tenant has no audit log entry to try to change');

  const attempts: string[] = [];
  for (const entry of before.slice(0, 5)) {
    for (const method of mutatingMethods) {
      const response = await api.fetch(`${listPath}/${entry.id}`, { method, data: {} });
      attempts.push(`${method} ${response.status()}`);
      expect(response.status(), `${method} on a stored audit log entry must be refused`).toBeGreaterThanOrEqual(400);
    }
  }
  for (const method of mutatingMethods) {
    const response = await api.fetch(listPath, { method, data: {} });
    expect(response.status(), `${method} on the audit log list must be refused`).toBeGreaterThanOrEqual(400);
  }

  const after = await api.get(listPath);
  expect(after.status()).toBe(200);
  const afterEntries = entriesOf(await after.json());
  let offset = afterEntries.length;
  const beforeIds = new Set(before.map((entry) => entry.id));
  for (const entry of afterEntries) beforeIds.delete(entry.id);
  while (beforeIds.size > 0) {
    const page = await api.get(`${listPath}?offset=${offset}`);
    expect(page.status()).toBe(200);
    const pageEntries = entriesOf(await page.json());
    afterEntries.push(...pageEntries);
    for (const entry of pageEntries) beforeIds.delete(entry.id);
    if (pageEntries.length === 0) break;
    offset += pageEntries.length;
  }
  console.log(`audit log refusals: ${attempts.join(' ')}`);
  expect(afterEntries.length, 'the audit log must not shrink').toBeGreaterThanOrEqual(before.length);
  const afterById = new Map(afterEntries.map((entry) => [entry.id, JSON.stringify(entry)]));
  const changed = before.filter((entry) => afterById.get(entry.id) !== JSON.stringify(entry)).map((entry) => entry.id);
  expect(changed, 'stored entries must be unchanged').toEqual([]);
  await api.dispose();
});
