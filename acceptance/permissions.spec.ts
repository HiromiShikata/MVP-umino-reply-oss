import { expect, test } from '@playwright/test';
import { uiSignIn } from './crawl';
import { seedAccount } from './helpers';

const menuLabels: Array<[string, string]> = [
  ['CallRecordManagement', '通話'],
  ['KnowledgeManagement', '回答情報'],
  ['UserOrganizationManagement', '利用者'],
  ['RoleManagement', 'ロール'],
  ['ResponseSettings', '設定'],
  ['AuditLogViewing', '操作記録'],
];

for (const [permission, label] of menuLabels) {
  test(`staff without ${permission} sees no ${label} menu item`, async ({ page }) => {
    await uiSignIn(page, await seedAccount('staff'));
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('link', { name: '問い合わせ', exact: true })).toHaveCount(1);
    await expect(page.getByRole('link', { name: label, exact: true })).toHaveCount(0);
  });
}
