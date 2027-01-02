import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808';
const host = new URL(baseURL).hostname;
if (host !== 'localhost' && host !== '127.0.0.1') {
  throw new Error(`ACCEPTANCE_BASE_URL must point to localhost, not ${host}`);
}
const webkitBaseURL = process.env.ACCEPTANCE_WEBKIT_BASE_URL ?? baseURL;
const webkitHost = new URL(webkitBaseURL).hostname;
if (webkitHost !== 'localhost' && webkitHost !== '127.0.0.1') {
  throw new Error(`ACCEPTANCE_WEBKIT_BASE_URL must point to localhost, not ${webkitHost}`);
}

export default defineConfig({
  testDir: '.',
  outputDir: join(tmpdir(), 'sample-kobo-acceptance-results'),
  workers: 4,
  timeout: 180_000,
  expect: { timeout: 3_000 },
  use: { baseURL, headless: true },
  reporter: [['list']],
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', viewport: { width: 1280, height: 900 } } },
    {
      name: 'webkit-mobile',
      testMatch: /(?:screens|mobile-menu|screen-errors|press).*\.spec\.ts$/,
      use: { ...devices['iPhone 13'], browserName: 'webkit', baseURL: webkitBaseURL, ignoreHTTPSErrors: true },
    },
  ],
});
