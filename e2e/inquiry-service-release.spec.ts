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

test('released golden path hands off a visitor inquiry and opens settings', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const visitor = await context.newPage();
  await visitor.goto(`${releasedBaseUrl}/w/sample-kobo?parent=https%3A%2F%2Fsample-kobo.example.com`);
  await expect(visitor.getByText('株式会社星砂ラボ', { exact: true })).toBeVisible();
  await visitor.getByLabel('質問を入力').fill('受付時間を教えてください');
  await visitor.getByRole('button', { name: '送信' }).click();
  await expect(visitor.getByText('担当者からご連絡します。メールアドレスか電話番号をお聞かせください。')).toBeVisible();
  const handoffForm = visitor.locator('form').filter({ has: visitor.getByLabel('メールアドレスか電話番号') });
  await handoffForm.getByLabel('メールアドレスか電話番号').fill('visitor@example.com');
  await handoffForm.getByRole('button', { name: '送信' }).click();
  await expect(visitor.getByRole('status')).toContainText('連絡先を受け付けました');

  const owner = await context.newPage();
  await owner.goto(`${releasedBaseUrl}/login`);
  await signIn(owner, 'released');
  await owner.getByRole('link', { name: '問い合わせ' }).click();
  await expect(owner.getByRole('heading', { name: '問い合わせ' })).toBeVisible();
  await owner.getByRole('link', { name: '受付時間を教えてください' }).click();
  await expect(owner.getByRole('heading', { name: '受付時間を教えてください' })).toBeVisible();
  await owner.getByRole('link', { name: '設定' }).click();
  await expect(owner).toHaveURL(/\/settings\/tenant$/);
  await expect(owner.getByRole('heading', { name: '設定' })).toBeVisible();
  await context.close();
});

test('unreleased golden path sends preparation screens to the account screen and keeps the widget unavailable', async ({
  page,
}) => {
  await page.goto(`${unreleasedBaseUrl}/login`);
  await signIn(page, 'unreleased');
  await page.goto(`${unreleasedBaseUrl}/inquiries`);
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { name: 'アカウント' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '準備中' })).toHaveCount(0);
  await page.getByRole('button', { name: 'オーナー' }).click();
  await page.getByRole('menuitem', { name: 'アカウント' }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.getByRole('button', { name: 'オーナー' }).click();
  await page.getByRole('menuitem', { name: 'ログアウト' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(`${unreleasedBaseUrl}/w/sample-kobo?parent=https%3A%2F%2Fsample-kobo.example.com`);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Stellar Dune Reply' })).toBeVisible();
});
