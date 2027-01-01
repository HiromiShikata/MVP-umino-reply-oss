import { expect, test } from '@playwright/test';
import { uiSignIn } from './crawl';
import { seedAccount } from './helpers';
import { expectNoScreenFailures, reportNotReached, walkScreens } from './screen-crawl';

const screenshotDirectory = process.env.ACCEPTANCE_SCREENSHOT_DIR;
if (!screenshotDirectory) throw new Error('ACCEPTANCE_SCREENSHOT_DIR is required before opening any page');

export const ownerScreenGroupTest = (title: string, patterns: readonly string[]): void => {
  test(title, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await uiSignIn(page, await seedAccount('owner'));
    const { failures, result } = await walkScreens(page, {
      patterns,
      widths: [1280, 390],
      keyboardWidth: 1280,
      screenshotDirectory,
      errors,
      maxPresses: 200,
      stopWhenAllChecked: true,
    });
    reportNotReached(patterns, result);
    console.log(`screens reached in this group: ${[...result.reachedPatterns].sort().join(' ')}`);
    expect(result.reachedPatterns.size, 'the walk reached screens').toBeGreaterThan(0);
    expect(
      patterns.filter((pattern) => !result.reachedPatterns.has(pattern)),
      'required owner screens not reached by pressing',
    ).toEqual([]);
    expectNoScreenFailures(failures);
  });
};
