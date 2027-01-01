import { expect, type Page, test } from '@playwright/test';
import { uiSignIn } from './crawl';
import { isPlaceholder, markNotRun, seedAccount } from './helpers';

const searchInquiries = async (page: Page, words: string) => {
  await page.getByRole('link', { name: '問い合わせ', exact: true }).click();
  await page.waitForLoadState('networkidle');
  if (await isPlaceholder(page)) markNotRun('the inquiry list is the placeholder screen (not built yet)');
  const search = page.getByRole('searchbox').or(page.getByPlaceholder('質問を検索')).first();
  await expect(search, 'the inquiry list has a search control').toBeVisible();
  const answered = page.waitForResponse((response) => new URL(response.url()).searchParams.get('q') === words);
  await search.fill(words);
  await search.press('Enter');
  await answered;
  await page.waitForLoadState('networkidle');
};

test('a staff account sees only viewable inquiries in the list and search', async ({ browser, page }) => {
  const ownerContext = await browser.newContext();
  const ownerPage = await ownerContext.newPage();
  try {
    await uiSignIn(ownerPage, await seedAccount('owner'));
    await searchInquiries(ownerPage, '受付記録表示確認の問い合わせです。');
    const ownerRows = ownerPage.locator('main a[href^="/inquiries/"]');
    await expect(ownerRows).not.toHaveCount(0);
  } finally {
    await ownerContext.close();
  }
  await uiSignIn(page, await seedAccount('staff'));
  await searchInquiries(page, '受付記録表示確認の問い合わせです。');
  const staffRows = page.locator('main a[href^="/inquiries/"]');
  await expect(staffRows).toHaveCount(0);
});
