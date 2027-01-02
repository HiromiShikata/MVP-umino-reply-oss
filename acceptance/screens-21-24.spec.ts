import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type Frame, type Page, test } from '@playwright/test';
import { uiSignIn } from './crawl';
import { checkRenderedScreen, placeholderText, seedAccount } from './helpers';
import { mailLinkTo } from './local-database';
import { expectNoScreenFailures, walkScreens } from './screen-crawl';

const screenshotDirectory = process.env.ACCEPTANCE_SCREENSHOT_DIR;
if (!screenshotDirectory) throw new Error('ACCEPTANCE_SCREENSHOT_DIR is required before opening any page');
const widths = [1280, 390] as const;

const collectErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`${error.message} (${page.url()})`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${message.text()} (${message.location().url})`);
  });
  return errors;
};

const superAdminScreens = ['/admin/tenants', '/admin/tenants/:id'] as const;

test('screens 21 and 22 (super administrator) render at 1280 px and 390 px', async ({ page }) => {
  const errors = collectErrors(page);
  await uiSignIn(page, await seedAccount('superAdmin'));
  const { failures, result } = await walkScreens(page, {
    patterns: superAdminScreens,
    widths,
    keyboardWidth: 1280,
    screenshotDirectory,
    errors,
    maxPresses: 100,
    stopWhenAllChecked: true,
  });
  console.log(`super administrator screens reached: ${[...result.reachedPatterns].sort().join(' ')}`);
  expect.soft(result.reachedPatterns.has('/admin/tenants'), 'screen 21 reached by pressing').toBe(true);
  expect.soft(result.reachedPatterns.has('/admin/tenants/:id'), 'screen 22 reached by pressing').toBe(true);
  expectNoScreenFailures(failures);
});

test('screen 23 (invitation) renders at 1280 px and 390 px for an invitation created during the run', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await uiSignIn(page, await seedAccount('owner'));
  await page.getByRole('link', { name: '利用者' }).click();
  await page.getByRole('button', { name: '招待' }).click();
  const address = `acceptance-invitee-${randomUUID()}@example.test`;
  await page.getByLabel('メールアドレス').last().fill(address);
  await page.getByRole('button', { name: '招待する' }).click();
  const link = await mailLinkTo(address, 'invitation', /https?:\/\/[^\s]+\/invitations\/[^\s]+/);
  const failures: string[] = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(link);
    failures.push(
      ...(await checkRenderedScreen(
        page,
        '/invitations/:token',
        width,
        screenshotDirectory,
        errors.splice(0),
        width === 1280,
      )),
    );
  }
  console.log(`screen 23 checked from an invitation created during the run: ${new URL(link).pathname.split('/')[1]}`);
  expectNoScreenFailures(failures);
});

const widgetFrame = (page: Page): Frame | undefined => page.frames().find((frame) => frame.url().includes('/w/'));

const pressNavigationLink = async (page: Page, href: string): Promise<void> => {
  const link = page.locator(`nav a[href="${href}"]`).first();
  if (await link.isVisible()) {
    await link.click();
    return;
  }
  await page.getByRole('button', { name: 'メニュー' }).click();
  const dialog = page.getByRole('dialog', { name: 'メニュー' });
  await expect(dialog).toBeVisible();
  await dialog.locator(`a[href="${href}"]`).click();
  await expect(dialog).toBeHidden();
};

const waitForWebSettingsSave = async (page: Page): Promise<void> => {
  await expect(page.getByText('保存しました。', { exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');
};

const checkWidget = async (page: Page, frame: Frame, width: number): Promise<string[]> => {
  const label = `widget (screen 24) at ${width}px`;
  const failures: string[] = [];
  await page.setViewportSize({ width, height: 900 });
  await expect
    .poll(async () =>
      (
        await frame
          .locator('body')
          .innerText()
          .catch(() => '')
      ).includes('ご用件'),
    )
    .toBe(true);
  const text = await frame.locator('body').innerText();
  if (text.includes(placeholderText)) failures.push(`${label}: shows the placeholder instead of the screen`);
  const overflow = await frame.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  if (overflow) failures.push(`${label}: content is wider than the frame`);
  const unnamed = await frame.locator('button, input, textarea, [role="button"]').evaluateAll(
    (elements) =>
      elements.filter((element) => {
        const htmlElement = element as HTMLElement;
        const visible = htmlElement.getBoundingClientRect().width > 0;
        const name = (htmlElement.getAttribute('aria-label') ?? htmlElement.textContent ?? '').trim();
        const labelled = htmlElement.getAttribute('placeholder') ?? htmlElement.id;
        return visible && name.length === 0 && !labelled;
      }).length,
  );
  if (unnamed > 0) failures.push(`${label}: ${unnamed} visible control(s) have no accessible name`);
  if (width === 1280) {
    await frame.locator('input, button').first().focus();
    const before = await frame.evaluate(() => document.activeElement?.outerHTML.slice(0, 80) ?? '');
    await page.keyboard.press('Tab');
    const after = await frame.evaluate(() => document.activeElement?.outerHTML.slice(0, 80) ?? '');
    if (before === after) failures.push(`${label}: keyboard Tab does not move focus inside the widget`);
  }
  await page.screenshot({ path: `${screenshotDirectory}/widget-embed-${width}.png`, fullPage: true });
  return failures;
};

test('screen 24 (web widget) renders at 1280 px and 390 px inside a page on another local port', async ({ page }) => {
  const errors = collectErrors(page);
  await uiSignIn(page, await seedAccount('owner'));
  errors.splice(0);
  await pressNavigationLink(page, '/settings/tenant');
  await page.waitForURL(/\/settings\/tenant$/);
  const webSettingsTab = page.getByRole('link', { name: 'Web' });
  await expect(webSettingsTab).toBeVisible();
  await webSettingsTab.click();
  await page.waitForURL(/\/settings\/web$/);
  const settingsUrl = page.url();
  const embedCode = (await page.locator('pre').first().innerText()).trim();
  expect(embedCode, 'the web settings show the embed code').toContain('data-site-code=');

  let server: Server | undefined;
  let restore: (() => Promise<void>) | undefined;
  try {
    server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(
        `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>サイト</title></head><body><h1>サイト</h1>${embedCode}</body></html>`,
      );
    });
    await new Promise<void>((done) => server?.listen(0, '127.0.0.1', done));
    const { port } = server.address() as AddressInfo;
    const siteOrigin = `http://localhost:${port}`;
    await page.getByRole('button', { name: 'サイトを追加' }).click();
    await page.getByLabel('サイトの URL').fill(siteOrigin);
    await page.getByRole('button', { name: '追加', exact: true }).click();
    await page.getByRole('button', { name: '保存' }).click();
    await waitForWebSettingsSave(page);
    restore = async () => {
      await page.goto(settingsUrl);
      await page.getByRole('button', { name: `${siteOrigin} を削除` }).click();
      await page.getByRole('button', { name: '保存' }).click();
      await waitForWebSettingsSave(page);
    };
    await page.goto(`${siteOrigin}/`);
    await expect.poll(() => widgetFrame(page) !== undefined).toBe(true);
    const frame = widgetFrame(page);
    if (!frame) throw new Error('the embed code did not open the widget');
    const failures: string[] = [];
    for (const width of widths) {
      failures.push(...(await checkWidget(page, frame, width)));
    }
    console.log(`screen 24 opened from the embed code on a local site: ${new URL(frame.url()).pathname}`);
    expect(errors, 'browser errors on the embedding page and the widget').toEqual([]);
    expectNoScreenFailures(failures);
  } finally {
    await restore?.();
    await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
  }
});
