import { readFile } from 'node:fs/promises';
import { type APIRequestContext, expect, type Page, request, test } from '@playwright/test';
import type { ApiSessionUser, TenantListResponse } from '../src/contract/v1/dto';
import { visibleTextContrast } from './contrast';
import { formatOverflowReport, type OverflowOffender, type OverflowSnapshot } from './overflow-report';

export type SeedAccount = { email: string; password: string };

export const requiredEnvironment = (name: string): string =>
  process.env[name] ??
  (() => {
    throw new Error(`${name} is required`);
  })();

type SeedFile = Record<string, SeedAccount | { email: string; generatedPassword: string } | string>;

export const seedAccount = async (name: string): Promise<SeedAccount> => {
  const file = process.env.ACCEPTANCE_SEED_ACCOUNTS_FILE;
  if (!file) throw new Error('ACCEPTANCE_SEED_ACCOUNTS_FILE is required');
  const parsed = JSON.parse(await readFile(file, 'utf8')) as SeedFile;
  const value = parsed[name];
  if (typeof value === 'string') {
    const email = name.includes('@') ? name : `${name}@example.test`;
    return { email, password: value };
  }
  if (value && 'email' in value && 'password' in value) return value;
  if (value && 'email' in value && 'generatedPassword' in value)
    return { email: value.email, password: value.generatedPassword };
  throw new Error(`Seed account ${name} is missing from ACCEPTANCE_SEED_ACCOUNTS_FILE`);
};

export const apiContext = async (baseURL: string): Promise<APIRequestContext> => request.newContext({ baseURL });

export const visitorHeaders = (allowedOrigins: readonly string[]): Record<string, string> => {
  const [origin] = allowedOrigins;
  if (!origin) throw new Error('The web settings of the seeded tenant allow no site');
  return { 'x-parent-origin': origin };
};

export const visitorContext = async (baseURL: string, allowedOrigins: readonly string[]): Promise<APIRequestContext> =>
  request.newContext({ baseURL, extraHTTPHeaders: visitorHeaders(allowedOrigins) });

export const markNotRun = (reason: string): never => {
  test.info().annotations.push({ type: 'not-run', description: reason });
  throw new Error(`cannot verify: ${reason}`);
};

export const notRunIfNotImplemented = (status: number, feature: string): void => {
  if (status === 501) markNotRun(`${feature} answers 501 in the running product (not implemented yet)`);
};

export const signIn = async (api: APIRequestContext, account: SeedAccount): Promise<void> => {
  const response = await api.post('/api/v1/session', { data: account });
  notRunIfNotImplemented(response.status(), 'POST /api/v1/session');
  expect(response.status()).toBe(200);
};

export const apiJson = async <T>(api: APIRequestContext, method: string, path: string, data?: unknown): Promise<T> => {
  const response = await api.fetch(path, { method, data });
  notRunIfNotImplemented(response.status(), `${method} ${path}`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as T;
};

export const expectStatus = async (
  api: APIRequestContext,
  method: string,
  path: string,
  status: number,
  data?: unknown,
) => {
  const response = await api.fetch(path, { method, data });
  notRunIfNotImplemented(response.status(), `${method} ${path}`);
  expect(response.status(), `${method} ${path}`).toBe(status);
  return response;
};

export const tenantList = async (api: APIRequestContext): Promise<Array<{ id: string }>> => {
  const session = await apiJson<{ user: ApiSessionUser }>(api, 'GET', '/api/v1/session');
  if (session.user.tenantId) return [{ id: session.user.tenantId }];
  const body = await apiJson<TenantListResponse>(api, 'GET', '/api/v1/admin/tenants');
  return [...body.tenants];
};

export const placeholderText = 'この画面は次の工程で作ります';

export const isPlaceholder = async (page: Page): Promise<boolean> =>
  (await page.locator('body').innerText()).includes(placeholderText);

export const collectOverflowSnapshot = (page: Page): Promise<OverflowSnapshot> =>
  page.evaluate(() => {
    const clientWidth = document.documentElement.clientWidth;
    const offenders: OverflowOffender[] = [];
    for (const element of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.right <= clientWidth + 0.5) continue;
      offenders.push({
        tag: element.tagName.toLowerCase(),
        role: element.getAttribute('role'),
        className: typeof element.className === 'string' ? element.className : '',
        text: element.textContent ?? '',
        left: box.left,
        right: box.right,
      });
    }
    offenders.sort((a, b) => b.right - a.right);
    const openDialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]'))
      .filter((dialog) => dialog.getClientRects().length > 0)
      .map((dialog) => dialog.getAttribute('aria-label') ?? dialog.textContent ?? '');
    return {
      url: window.location.href,
      openDialogs,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth,
      offenders: offenders.slice(0, 10),
    };
  });

export const expectNoHorizontalOverflow = async (page: Page) => {
  try {
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(await page.evaluate(() => document.documentElement.clientWidth));
  } catch {
    throw new Error(formatOverflowReport(await collectOverflowSnapshot(page)));
  }
};

export const assertKeyboardBehavior = async (page: Page): Promise<void> => {
  const focusKey = () =>
    page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return 'body';
      const parts: string[] = [];
      let node: Element | null = element;
      while (node && node !== document.documentElement) {
        const parent: Element | null = node.parentElement;
        const sameTag = parent ? Array.from(parent.children).filter((child) => child.tagName === node?.tagName) : [];
        const position = sameTag.length > 1 ? `[${sameTag.indexOf(node) + 1}]` : '';
        parts.unshift(`${node.tagName}${position}`);
        node = parent;
      }
      return parts.join('>');
    });
  const focusIndicator = async () => {
    const focused = page.locator(':focus');
    await expect(focused).toHaveAccessibleName(/.+/);
    await expect
      .poll(() =>
        focused.evaluate((element) => {
          const style = getComputedStyle(element);
          return (
            style.outlineStyle !== 'none' ||
            style.boxShadow !== 'none' ||
            style.getPropertyValue('outline-width') !== '0px'
          );
        }),
      )
      .toBe(true);
  };

  await page.evaluate(() => {
    const body = document.body;
    const previousTabIndex = body.getAttribute('tabindex');
    body.setAttribute('tabindex', '-1');
    body.focus({ preventScroll: true });
    if (previousTabIndex === null) body.removeAttribute('tabindex');
    else body.setAttribute('tabindex', previousTabIndex);
  });
  await page.keyboard.press('Tab');
  const first = await focusKey();
  expect(first).not.toBe('body');
  await focusIndicator();
  const seen = new Set([first]);
  let previous = first;
  for (let count = 0; count < 100; count += 1) {
    await page.keyboard.press('Tab');
    const current = await focusKey();
    if (current === previous) continue;
    previous = current;
    if (current === first) return;
    if (current === 'body') continue;
    expect(seen.has(current), 'keyboard focus must cycle back to the first element').toBe(false);
    seen.add(current);
    await focusIndicator();
  }
  throw new Error('Keyboard focus did not return to the first element within 100 tabs');
};

export const assertButtonsNamed = async (page: Page): Promise<void> => {
  const buttons = page.getByRole('button');
  const visible = [];
  for (let index = 0; index < (await buttons.count()); index += 1) {
    const button = buttons.nth(index);
    if (await button.isVisible()) visible.push(button);
  }
  expect(visible.length, 'the screen shows at least one button').toBeGreaterThan(0);
  for (const button of visible) await expect(button).toHaveAccessibleName(/.+/);
};

export const checkRenderedScreen = async (
  page: Page,
  path: string,
  width: number,
  screenshotDirectory: string,
  pageErrors: readonly string[],
  withKeyboard: boolean,
): Promise<string[]> => {
  const failures: string[] = [];
  const label = `${path} at ${width}px`;
  const shot = `${screenshotDirectory}/${path.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'root'}-${width}.png`;
  try {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForLoadState('networkidle');
    if (await isPlaceholder(page)) failures.push(`${label}: shows the placeholder instead of the screen`);
    try {
      await expectNoHorizontalOverflow(page);
    } catch (error) {
      failures.push(
        `${label}: content is wider than the screen\n${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (withKeyboard) {
      try {
        await assertKeyboardBehavior(page);
      } catch (error) {
        failures.push(
          `${label}: keyboard-only operation fails: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    try {
      await assertButtonsNamed(page);
    } catch {
      failures.push(`${label}: a visible button has no accessible name`);
    }
    const contrastViolations = await visibleTextContrast(page);
    for (const violation of contrastViolations)
      failures.push(`${label}: contrast violation element=${violation.element} ratio=${violation.ratio.toFixed(2)}`);
    if (pageErrors.length > 0) failures.push(`${label}: browser errors: ${pageErrors.join(' | ')}`);
  } finally {
    await page.screenshot({ path: shot, fullPage: true });
  }
  return failures;
};
