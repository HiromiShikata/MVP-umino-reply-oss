import { expect, type Page, test } from '@playwright/test';
import { type CrawlResult, crawlFromStart, patternOf, recordScreenPatterns } from './crawl';
import { checkRenderedScreen } from './helpers';

export type WalkOptions = {
  readonly patterns: readonly string[];
  readonly widths: readonly number[];
  readonly keyboardWidth: number;
  readonly screenshotDirectory: string;
  readonly errors: string[];
  readonly maxPresses: number;
  readonly stopWhenAllChecked?: boolean;
};

export type WalkOutcome = { readonly failures: string[]; readonly result: CrawlResult };

export const walkScreens = async (page: Page, options: WalkOptions): Promise<WalkOutcome> => {
  const failures: string[] = [];
  const checked = new Set<string>();
  let idleControls = 0;
  const recordIdleLimit = 60;
  const result = await crawlFromStart(
    page,
    options.maxPresses,
    async (path) => {
      const pattern = patternOf(path);
      if (!pattern || !options.patterns.includes(pattern)) return;
      if (!checked.has(pattern)) idleControls = 0;
      checked.add(pattern);
      for (const width of options.widths) {
        failures.push(
          ...(await checkRenderedScreen(
            page,
            path,
            width,
            options.screenshotDirectory,
            options.errors.splice(0),
            width === options.keyboardWidth,
          )),
        );
      }
      await page.setViewportSize({ width: options.widths[0] ?? 1280, height: 900 });
    },
    () => {
      if (options.stopWhenAllChecked !== true) return false;
      if (options.patterns.every((pattern) => checked.has(pattern))) return true;
      const withoutRecord = options.patterns.filter((pattern) => !recordScreenPatterns.has(pattern));
      if (!withoutRecord.every((pattern) => checked.has(pattern))) return false;
      idleControls += 1;
      return idleControls > recordIdleLimit;
    },
    (path) => {
      const detailPattern =
        path === '/inquiries'
          ? '/inquiries/:id'
          : path === '/calls'
            ? '/calls/:id'
            : path === '/knowledge'
              ? '/knowledge/:id'
              : undefined;
      return detailPattern !== undefined && options.patterns.includes(detailPattern) && !checked.has(detailPattern);
    },
  );
  return { failures, result };
};

export const reportNotReached = (patterns: readonly string[], result: CrawlResult): void => {
  const notReached = patterns.filter((pattern) => !result.reachedPatterns.has(pattern));
  if (notReached.length === 0) return;
  const reasons = notReached.map((pattern) =>
    recordScreenPatterns.has(pattern)
      ? `${pattern} (opens from a record; no record of this kind is reached by pressing)`
      : `${pattern} (not reached by pressing from the start page)`,
  );
  test.info().annotations.push({ type: 'not-run', description: `screens not reached: ${reasons.join('; ')}` });
};

export const expectNoScreenFailures = (failures: readonly string[]): void => {
  expect(failures, 'screen failures').toEqual([]);
};
