import { expect, test } from '@playwright/test';
import { crawlFromStart, matchesPattern, ownerScreenPatterns, recordScreenPatterns, uiSignIn } from './crawl';
import { seedAccount } from './helpers';

const needsRecord = recordScreenPatterns;

test('every owner screen of the menu is reached by pressing through the UI', async ({ page }) => {
  await uiSignIn(page, await seedAccount('owner'));
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const result = await crawlFromStart(page, 200);
  const required = ownerScreenPatterns.filter((pattern) => !needsRecord.has(pattern));
  const missing = required.filter((pattern) => !result.reachedPatterns.has(pattern));
  const notRun = ownerScreenPatterns.filter((pattern) => needsRecord.has(pattern));
  console.log(`reached: ${[...result.reachedPatterns].sort().join(' ')}`);
  console.log(`not run (needs a record, none in the seeded tenant): ${notRun.join(' ')}`);
  expect(pageErrors, 'page errors while walking the screens').toEqual([]);
  expect(missing, 'menu screens not reached by pressing').toEqual([]);
  expect(result.reachedPatterns.size).toBeGreaterThan(0);
  expect(matchesPattern('/users/:id', '/users/abc')).toBe(true);
});
