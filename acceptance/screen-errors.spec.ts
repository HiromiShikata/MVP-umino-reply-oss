import { expect, test } from '@playwright/test';
import { uiSignIn } from './crawl';
import { seedAccount } from './helpers';

const errorText = /エラー|失敗|通信|入力してください|正しく入力|読み込めません/;

const pressScreen = async (page: import('@playwright/test').Page, href: string) => {
  const name =
    href === '/knowledge' ? '回答情報' : href === '/users' ? '利用者' : href === '/roles' ? 'ロール' : '組織';
  if ((page.viewportSize()?.width ?? 1280) <= 390 && (href === '/organizations' || href === '/roles')) {
    await page.getByRole('button', { name: 'メニュー' }).click();
    await page.getByRole('dialog', { name: 'メニュー' }).getByRole('link', { name, exact: true }).click();
  } else {
    await page.getByRole('link', { name, exact: true }).click();
  }
  await expect(page).toHaveURL(new RegExp(`${href.replaceAll('/', '\\/')}$`));
};

const openCreationForm = async (page: import('@playwright/test').Page, screen: string) => {
  if (screen === 'knowledge creation') {
    await page.getByRole('link', { name: '追加', exact: true }).click();
    await expect(page).toHaveURL(/\/knowledge\/new$/);
  } else await page.getByRole('button', { name: screen === 'user invitation' ? '招待' : '追加' }).click();
  await expect(page.locator('main')).toBeVisible();
};

const submitInvalid = async (page: import('@playwright/test').Page, screen: string) => {
  const area = page.locator('[role="dialog"], main').last();
  const fields = area.locator('input:not([type="hidden"]):not([type="checkbox"]):not([disabled]), textarea');
  await expect(fields.first(), `${screen} has an input form`).toBeVisible();
  for (let index = 0; index < (await fields.count()); index += 1) {
    const field = fields.nth(index);
    if ((await field.getAttribute('type')) === 'email') await field.fill('not-an-email');
    else await field.fill('');
  }
  const submit = area.getByRole('button', { name: /作成|保存|招待|登録|追加|確定/ }).last();
  await expect(submit, `${screen} has a submit button`).toBeVisible();
  if (await submit.isDisabled()) {
    await expect(area).toContainText(errorText);
    return;
  }
  await area.evaluate((element) => {
    element.addEventListener('invalid', () => element.setAttribute('data-invalid-reported', 'true'), true);
  });
  await submit.click();
  await expect
    .poll(
      async () =>
        errorText.test(await area.innerText()) || (await area.getAttribute('data-invalid-reported')) === 'true',
      { message: `${screen} shows a message or the browser's own input error` },
    )
    .toBe(true);
};

test('creation and invitation forms show visible input errors', async ({ page }) => {
  await uiSignIn(page, await seedAccount('owner'));
  await pressScreen(page, '/knowledge');
  await openCreationForm(page, 'knowledge creation');
  await submitInvalid(page, 'knowledge creation');
  await pressScreen(page, '/users');
  await openCreationForm(page, 'user invitation');
  await submitInvalid(page, 'user invitation');
  await page.keyboard.press('Escape');
  await pressScreen(page, '/organizations');
  await openCreationForm(page, 'organization creation');
  await submitInvalid(page, 'organization creation');
  await pressScreen(page, '/roles');
  await page.getByRole('button', { name: 'ロールを作成' }).click();
  await expect(page).toHaveURL(/\/roles\/new$/);
  await submitInvalid(page, 'role creation');
});

test('a communication failure shows a visible failure message', async ({ page }) => {
  await uiSignIn(page, await seedAccount('owner'));
  await page.getByRole('link', { name: '問い合わせ', exact: true }).click();
  await expect(page.getByRole('heading', { name: '問い合わせ' })).toBeVisible();
  await page.route('**/api/v1/tenants/*/inquiries**', (route) => route.abort());
  await page.reload();
  await expect(page.locator('main')).toContainText(errorText);
});
