import { expect, test } from '@playwright/test';
import { crawlFromStart, uiSignIn } from './crawl';
import { seedAccount } from './helpers';

test('every control that looks operable reacts when pressed', async ({ page }) => {
  await uiSignIn(page, await seedAccount('owner'));
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const result = await crawlFromStart(page, 200);
  const dead = result.controls.filter((control) => control.effect === 'none');
  const skipped = result.controls.filter((control) => control.effect === 'skipped-destructive');
  console.log(`pressed: ${result.controls.filter((control) => control.checked).length}`);
  console.log(
    `not pressed (changes data or ends the session): ${skipped.map((control) => `${control.fromPath} 「${control.label}」`).join(' | ')}`,
  );
  for (const control of dead) console.log(`dead control: ${control.fromPath} ${control.kind} 「${control.label}」`);
  expect(pageErrors, 'page errors while pressing controls').toEqual([]);
  expect(
    dead.map((control) => `${control.fromPath} 「${control.label}」`),
    'controls with no effect',
  ).toEqual([]);
});
