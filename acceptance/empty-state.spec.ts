import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { crawlFromStart, patternOf, uiSignIn } from './crawl';
import { isPlaceholder, seedAccount } from './helpers';
import { mailLinkTo } from './local-database';

const listPatterns = ['/inquiries', '/calls', '/knowledge', '/organizations'];

const createEmptyTenantOwner = async (
  page: Parameters<typeof uiSignIn>[0],
): Promise<{ email: string; password: string }> => {
  const suffix = randomUUID();
  const email = `empty-state-owner-${suffix}@example.test`;
  const password = `Empty-State-${suffix}-2026`;
  await uiSignIn(page, await seedAccount('superAdmin'));
  await page.getByRole('link', { name: 'テナント' }).click();
  await page.getByRole('button', { name: 'テナントを追加' }).click();
  await page.getByPlaceholder('会社名').fill(`空の状態の確認 ${suffix.slice(0, 8)}`);
  await page.getByPlaceholder('所有者メールアドレス').fill(email);
  await page.getByRole('button', { name: '作成' }).click();
  const link = await mailLinkTo(email, 'invitation', /https?:\/\/[^\s]+\/invitations\/[^\s]+/);
  await page.goto(link);
  await page.getByLabel('名前').fill('空の状態の確認');
  await page.getByLabel('パスワード').fill(password);
  await page.getByRole('button', { name: '参加' }).click();
  return { email, password };
};

test('list screens without rows show a heading and an empty state', async ({ page }) => {
  await uiSignIn(page, await createEmptyTenantOwner(page));
  const failures: string[] = [];
  const checked: string[] = [];
  const notJudged: string[] = [];
  await crawlFromStart(page, 200, async (path) => {
    const pattern = patternOf(path);
    if (!pattern || !listPatterns.includes(pattern)) return;
    checked.push(pattern);
    if (await isPlaceholder(page)) {
      notJudged.push(`${pattern} (the placeholder is shown; the screen is not built yet)`);
      return;
    }
    const heading = page.getByRole('heading', { level: 1 });
    if (!(await heading.first().isVisible())) {
      failures.push(`${path}: no level-1 heading`);
      return;
    }
    const headingText = (await heading.first().innerText()).trim();
    const rows = await page.locator('tbody tr, [role="row"]:not(:first-child), [role="listitem"]').count();
    if (rows > 0) {
      notJudged.push(`${pattern} (${rows} rows exist, so no empty state is shown)`);
      return;
    }
    const mainText = (
      await page
        .locator('main')
        .first()
        .innerText()
        .catch(() => '')
    ).trim();
    const bodyLines = mainText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && line !== headingText);
    if (bodyLines.length === 0) failures.push(`${path}: no empty-state text below the heading`);
  });
  if (notJudged.length > 0)
    test.info().annotations.push({ type: 'not-run', description: `empty state not judged: ${notJudged.join('; ')}` });
  console.log(`checked list screens: ${checked.join(' ')}`);
  console.log('empty-state screens left out: /users /roles /audit-logs (a tenant with an owner always has rows there)');
  expect(failures, 'empty-state failures').toEqual([]);
  expect(new Set(checked).size, 'list screens reached by pressing').toBe(listPatterns.length);
});
