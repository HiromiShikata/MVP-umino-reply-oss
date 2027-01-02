import { expect, type Page } from '@playwright/test';
import { installPressProbe, walkPress } from './press';

export const specScreenPatterns = [
  '/login',
  '/inquiries',
  '/inquiries/:id',
  '/calls',
  '/calls/:id',
  '/knowledge',
  '/knowledge/:id',
  '/settings/tenant',
  '/settings/bot',
  '/settings/web',
  '/settings/phone',
  '/users',
  '/users/:id',
  '/users/import',
  '/organizations',
  '/organizations/import',
  '/roles',
  '/roles/new',
  '/audit-logs',
  '/account',
  '/admin/tenants',
  '/admin/tenants/:id',
  '/invitations/:token',
  '/w/:site',
] as const;

export const ownerScreenPatterns = specScreenPatterns.slice(1, 20);
export const ownerLinkedScreenPatterns = ['/invitations/:token', '/w/:site'] as const;

export const ownerScreenGroups = {
  inquiriesAndCalls: ['/inquiries', '/inquiries/:id', '/calls', '/calls/:id'],
  knowledgeAndSettings: [
    '/knowledge',
    '/knowledge/:id',
    '/settings/tenant',
    '/settings/bot',
    '/settings/web',
    '/settings/phone',
  ],
  usersOrganizationsAndRoles: [
    '/users',
    '/users/:id',
    '/users/import',
    '/organizations',
    '/organizations/import',
    '/roles',
    '/roles/new',
  ],
  auditLogAndAccount: ['/audit-logs', '/account'],
} as const;

export const recordScreenPatterns = new Set(['/inquiries/:id', '/calls/:id', '/knowledge/:id', '/users/:id']);

export const matchesPattern = (pattern: string, path: string): boolean => {
  const patternParts = pattern.split('/');
  const pathParts = path.split('/');
  if (patternParts.length !== pathParts.length) return false;
  return patternParts.every((part, index) => part.startsWith(':') || part === pathParts[index]);
};

export const patternOf = (path: string): string | undefined =>
  specScreenPatterns.find((pattern) => pattern === path) ??
  specScreenPatterns.find((pattern) => matchesPattern(pattern, path));

export const destructiveLabel =
  /削除|ログアウト|送信|保存|確定|無効|停止|消す|発行|招待|同意|取り消|実行|承認|却下|訂正|公開|取込|取り込み|変更|の受付/;

export type CrawlControl = {
  kind: 'link' | 'button';
  label: string;
  checked: boolean;
  effect: 'navigated' | 'reacted' | 'none' | 'skipped-destructive' | 'current-page' | 'not-shown' | 'pressed-before';
  fromPath: string;
  toPath?: string;
};

export type CrawlResult = {
  reachedPatterns: Set<string>;
  controls: CrawlControl[];
};

const controlSelector =
  'a[href^="/"]:not([href^="/api"]), button, [role="button"], [role="tab"], [role="menuitem"], tbody tr, [role="listitem"]';

type Snapshot = { path: string; text: string; states: string; apiRequests: number; dialogs: number };

const snapshot = async (page: Page, apiCounter: { count: number }): Promise<Snapshot> => ({
  path: new URL(page.url()).pathname,
  text: await page.evaluate(() => document.body.textContent),
  states: await page.evaluate(() =>
    Array.from(document.querySelectorAll('[aria-checked],[aria-selected],[aria-pressed],[aria-expanded]'), (element) =>
      ['aria-checked', 'aria-selected', 'aria-pressed', 'aria-expanded']
        .map((name) => element.getAttribute(name))
        .join(),
    ).join('|'),
  ),
  apiRequests: apiCounter.count,
  dialogs: await page.locator('[role="dialog"], [role="menu"], [role="listbox"], dialog').count(),
});

type VisibleControl = { index: number; kind: 'link' | 'button'; label: string; href: string | null };

const visibleControlLabels = async (page: Page): Promise<VisibleControl[]> =>
  page
    .locator(controlSelector)
    .filter({ visible: true })
    .evaluateAll((elements) =>
      elements
        .map((element) => {
          const htmlElement = element as HTMLElement;
          const rect = htmlElement.getBoundingClientRect();
          const visible = rect.width > 0 && rect.height > 0 && getComputedStyle(htmlElement).visibility !== 'hidden';
          const disabled = (htmlElement as HTMLButtonElement).disabled === true;
          const row = htmlElement.matches('tbody tr, [role="listitem"]');
          const operable = !row || getComputedStyle(htmlElement).cursor === 'pointer';
          const label = (htmlElement.getAttribute('aria-label') ?? htmlElement.textContent ?? '').trim().slice(0, 60);
          const kind: 'link' | 'button' = htmlElement.tagName === 'A' ? 'link' : 'button';
          const href = htmlElement.tagName === 'A' ? htmlElement.getAttribute('href') : null;
          return visible && !disabled && operable ? { kind, label, href } : undefined;
        })
        .filter((item): item is Omit<VisibleControl, 'index'> => item !== undefined)
        .map((control, index) => ({ index, ...control })),
    );

const currentIndexOf = async (page: Page, key: string): Promise<number | undefined> => {
  const deadline = Date.now() + 3000;
  for (;;) {
    const found = (await visibleControlLabels(page)).find((control) => `${control.kind}|${control.label}` === key);
    if (found || Date.now() >= deadline) return found?.index;
    await page.waitForTimeout(100);
  }
};

export const crawlFromStart = async (
  page: Page,
  maxPresses: number,
  onPage: (path: string) => Promise<void> = async () => {},
  shouldStop: () => boolean = () => false,
  prioritizeRecordLink: (path: string) => boolean = () => false,
): Promise<CrawlResult> => {
  await installPressProbe(page);
  const apiCounter = { count: 0 };
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api')) apiCounter.count += 1;
  });
  const result: CrawlResult = { reachedPatterns: new Set<string>(), controls: [] };
  const visitedPaths = new Set<string>();
  const budget = { presses: 0 };
  page.on('filechooser', () => {
    apiCounter.count += 1;
  });
  const pressedLinks = new Set<string>();

  const crawlPage = async (pagePath: string): Promise<void> => {
    visitedPaths.add(pagePath);
    const pattern = patternOf(pagePath);
    if (pattern) result.reachedPatterns.add(pattern);
    await page
      .locator('main')
      .getByText('読み込み中', { exact: true })
      .first()
      .waitFor({ state: 'hidden', timeout: 3000 })
      .catch(() => undefined);
    await onPage(pagePath);
    const pressedKeys = new Set<string>();
    const recordListPrefix =
      pagePath === '/inquiries'
        ? '/inquiries/'
        : pagePath === '/calls'
          ? '/calls/'
          : pagePath === '/knowledge'
            ? '/knowledge/'
            : undefined;
    let candidates = await visibleControlLabels(page);
    if (recordListPrefix && prioritizeRecordLink(pagePath)) {
      const row = page.locator(`main a[href^="${recordListPrefix}"]`).first();
      await row.waitFor({ state: 'visible', timeout: 3000 }).catch(() => undefined);
      candidates = await visibleControlLabels(page);
      const firstRow = candidates.find((candidate) => candidate.href?.startsWith(recordListPrefix));
      if (firstRow) candidates = [firstRow, ...candidates.filter((candidate) => candidate.index !== firstRow.index)];
    }
    for (const candidate of candidates) {
      if (shouldStop()) break;
      const key = `${candidate.kind}|${candidate.label}`;
      if (pressedKeys.has(key)) continue;
      pressedKeys.add(key);
      if (destructiveLabel.test(candidate.label)) {
        result.controls.push({
          kind: candidate.kind,
          label: candidate.label,
          checked: false,
          effect: 'skipped-destructive',
          fromPath: pagePath,
        });
        continue;
      }
      if (candidate.kind === 'link' && candidate.href && new URL(candidate.href, page.url()).pathname === pagePath) {
        result.controls.push({
          kind: candidate.kind,
          label: candidate.label,
          checked: false,
          effect: 'current-page',
          fromPath: pagePath,
        });
        continue;
      }
      if (candidate.kind === 'link' && candidate.href) {
        const link = `${candidate.label}|${candidate.href}`;
        if (pressedLinks.has(link)) {
          result.controls.push({
            kind: candidate.kind,
            label: candidate.label,
            checked: false,
            effect: 'pressed-before',
            fromPath: pagePath,
          });
          continue;
        }
        pressedLinks.add(link);
      }
      if (budget.presses >= maxPresses) break;
      budget.presses += 1;
      const before = await snapshot(page, apiCounter);
      const index = await currentIndexOf(page, key);
      if (index === undefined) {
        result.controls.push({
          kind: candidate.kind,
          label: candidate.label,
          checked: false,
          effect: 'not-shown',
          fromPath: pagePath,
        });
        continue;
      }
      await walkPress(page, page.locator(controlSelector).filter({ visible: true }).nth(index));
      if (candidate.kind === 'link') {
        await page.waitForURL((url) => url.pathname !== before.path, { timeout: 3000 }).catch(() => undefined);
      }
      await page.waitForTimeout(800);
      const after = await snapshot(page, apiCounter);
      if (after.path !== before.path) {
        const toPattern = patternOf(after.path);
        if (toPattern) result.reachedPatterns.add(toPattern);
        result.controls.push({
          kind: candidate.kind,
          label: candidate.label,
          checked: true,
          effect: 'navigated',
          fromPath: pagePath,
          toPath: after.path,
        });
        if (!visitedPaths.has(after.path)) await crawlPage(after.path);
        for (let step = 0; step < 5; step++) {
          await page.goBack();
          if (new URL(page.url()).pathname === pagePath) break;
        }
        await expect(page).toHaveURL(new RegExp(`${escapeRegExp(pagePath)}$`), { timeout: 3000 });
        continue;
      }
      const reacted =
        after.text !== before.text ||
        after.states !== before.states ||
        after.apiRequests !== before.apiRequests ||
        after.dialogs !== before.dialogs;
      result.controls.push({
        kind: candidate.kind,
        label: candidate.label,
        checked: true,
        effect: reacted ? 'reacted' : 'none',
        fromPath: pagePath,
      });
      await page.keyboard.press('Escape');
    }
  };

  await crawlPage(new URL(page.url()).pathname);
  return result;
};

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const uiSignIn = async (page: Page, account: { email: string; password: string }): Promise<void> => {
  await installPressProbe(page);
  await page.goto('/');
  await page.getByLabel('メールアドレス').fill(account.email);
  await page.getByLabel('パスワード').fill(account.password);
  const result = await walkPress(page, page.getByRole('button', { name: 'ログイン' }));
  if (!result.changed) throw new Error('dead control: the press caused nothing');
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 3000 });
  await expect(page.getByRole('navigation').filter({ visible: true }).first()).toBeVisible();
};
