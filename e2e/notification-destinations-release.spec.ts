import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

type SeedAccounts = {
  owner: { email: string; password: string };
};

const runtimeRoot = process.env.E2E_RUNTIME_ROOT;
if (runtimeRoot === undefined) {
  throw new Error('E2E_RUNTIME_ROOT is required');
}
const releasedBaseUrl = `http://127.0.0.1:${process.env.E2E_RELEASED_PORT ?? '8941'}`;
const unreleasedBaseUrl = `http://127.0.0.1:${process.env.E2E_UNRELEASED_PORT ?? '8942'}`;

const accountsFor = (state: 'released' | 'unreleased'): SeedAccounts =>
  JSON.parse(readFileSync(join(runtimeRoot, `${state}-seed-accounts.json`), 'utf8')) as SeedAccounts;

const signIn = async (page: import('@playwright/test').Page, state: 'released' | 'unreleased') => {
  const account = accountsFor(state).owner;
  await page.getByLabel('メールアドレス').fill(account.email);
  await page.getByLabel('パスワード').fill(account.password);
  await page.getByRole('button', { name: 'ログイン' }).click();
  await expect(page).toHaveURL(/\/account$/);
};

test('released golden path adds, tests, stops and resumes an email destination', async ({ page }) => {
  await page.goto(`${releasedBaseUrl}/login`);
  await signIn(page, 'released');
  await page.getByRole('link', { name: '設定' }).click();
  await expect(page).toHaveURL(/\/settings\/tenant$/);
  await page.getByRole('link', { name: '通知先' }).click();
  await expect(page).toHaveURL(/\/settings\/notifications$/);
  await expect(page.getByRole('heading', { name: '通知先の設定' })).toBeVisible();

  await page.getByLabel('名前').fill('Golden Path Email');
  await page.getByLabel('メールアドレス').fill('golden-path@example.com');
  await page.getByRole('button', { name: '追加' }).click();

  const destination = page.getByText('Golden Path Email', { exact: true }).locator('xpath=ancestor::li');
  await expect(destination).toContainText('golden-path@example.com');
  await destination.getByRole('button', { name: '試し送り' }).click();
  await expect(destination).toContainText('試し送りに成功しました');
  await destination.getByRole('button', { name: '停止' }).click();
  await expect(destination).toContainText('停止中');
  await destination.getByRole('button', { name: '再開' }).click();
  await expect(destination).not.toContainText('停止中');
  await expect(destination.getByRole('button', { name: '停止' })).toBeVisible();
});

test('unreleased golden path hides the notification destinations tab', async ({ page }) => {
  await page.goto(`${unreleasedBaseUrl}/login`);
  await signIn(page, 'unreleased');
  await page.getByRole('link', { name: '設定' }).click();
  await expect(page).toHaveURL(/\/settings\/tenant$/);
  await expect(page.getByRole('link', { name: '通知先' })).toHaveCount(0);
});
