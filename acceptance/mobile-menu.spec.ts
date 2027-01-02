import { expect, type Page, test } from '@playwright/test';
import { matchesPattern, ownerScreenPatterns, recordScreenPatterns, uiSignIn } from './crawl';
import { seedAccount } from './helpers';

const screenshotDirectory = process.env.ACCEPTANCE_SCREENSHOT_DIR;
if (!screenshotDirectory) throw new Error('ACCEPTANCE_SCREENSHOT_DIR is required before opening any page');

const superAdminScreens = ['/admin/tenants', '/admin/tenants/:id'] as const;
const maxPresses = 60;

const waitForLoadedScreen = (page: Page) => expect(page.getByText('読み込み中', { exact: true })).toHaveCount(0);

const linksIn = (page: Page, scope: string): Promise<string[]> =>
  page
    .locator(`${scope} a[href^="/"]:not([href^="/api"])`)
    .filter({ visible: true })
    .evaluateAll((elements) => elements.map((element) => element.getAttribute('href') ?? ''));

const walkByMenu = async (page: Page, patterns: readonly string[], screenshotPrefix: string) => {
  const visited = new Set<string>();
  const reached = new Set<string>();
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const menuButton = () => page.getByRole('button', { name: 'メニュー' });
  const pressNext = async (): Promise<boolean> => {
    const bottomNext = (await linksIn(page, 'nav')).find((href) => !visited.has(href));
    if (bottomNext) {
      visited.add(bottomNext);
      await page.locator(`nav a[href="${bottomNext}"]`).filter({ visible: true }).click();
      await waitForLoadedScreen(page);
      return true;
    }
    if ((await menuButton().count()) > 0) {
      await menuButton().click();
      const dialog = page.getByRole('dialog', { name: 'メニュー' });
      await expect(dialog).toBeVisible({ timeout: 3000 });
      const menuNext = (await linksIn(page, '[role="dialog"]')).find((href) => !visited.has(href));
      if (menuNext) {
        visited.add(menuNext);
        await dialog.locator(`a[href="${menuNext}"]`).click();
        await expect(dialog).toBeHidden({ timeout: 3000 });
        await waitForLoadedScreen(page);
        return true;
      }
      await page.keyboard.press('Escape');
    }
    const contentNext = (await linksIn(page, 'main')).find((href) => !visited.has(href));
    if (!contentNext) return false;
    visited.add(contentNext);
    await page.locator(`main a[href="${contentNext}"]`).filter({ visible: true }).first().click();
    await waitForLoadedScreen(page);
    return true;
  };
  for (let press = 0; press < maxPresses; press++) {
    await waitForLoadedScreen(page);
    if (!(await pressNext())) break;
    const path = new URL(page.url()).pathname;
    for (const pattern of patterns) if (matchesPattern(pattern, path)) reached.add(pattern);
    await waitForLoadedScreen(page);
    await page.screenshot({ path: `${screenshotDirectory}/${screenshotPrefix}-${press}.png`, fullPage: true });
  }
  expect(pageErrors, 'page errors while walking the menu at 390 px').toEqual([]);
  return reached;
};

test('owner screens are all reached through the 390 px mobile menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await uiSignIn(page, await seedAccount('owner'));
  const openedElsewhere = new Set(['/account', '/users/import', '/organizations/import', '/roles/new']);
  const required = ownerScreenPatterns.filter(
    (pattern) => !recordScreenPatterns.has(pattern) && !openedElsewhere.has(pattern),
  );
  const reached = await walkByMenu(page, required, 'mobile-owner');
  console.log(`owner screens reached through the 390 px menu: ${[...reached].sort().join(' ')}`);
  expect(
    required.filter((pattern) => !reached.has(pattern)),
    'owner screens not reached through the menu',
  ).toEqual([]);
});

test('super administrator screen 21 is reached through the 390 px mobile menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await uiSignIn(page, await seedAccount('superAdmin'));
  const reached = await walkByMenu(page, superAdminScreens, 'mobile-superadmin');
  console.log(`super administrator screens reached through the 390 px menu: ${[...reached].sort().join(' ')}`);
  expect(
    superAdminScreens.filter((pattern) => pattern !== '/admin/tenants/:id' && !reached.has(pattern)),
    'screen 21 not reached',
  ).toEqual([]);
});
