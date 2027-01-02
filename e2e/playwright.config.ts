import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const runtimeRoot = process.env.E2E_RUNTIME_ROOT ?? mkdtempSync(join(tmpdir(), 'sample-kobo-reply-e2e-'));
process.env.E2E_RUNTIME_ROOT = runtimeRoot;

const releasedPersist = join(runtimeRoot, 'released');
const unreleasedPersist = join(runtimeRoot, 'unreleased');
const releasedPort = process.env.E2E_RELEASED_PORT ?? '8941';
const unreleasedPort = process.env.E2E_UNRELEASED_PORT ?? '8942';
const unreleasedState = process.env.E2E_UNRELEASED_STATE ?? 'unreleased';
const chromiumPath = process.env.E2E_CHROMIUM_PATH;

export default defineConfig({
  testDir: '.',
  testMatch: ['inquiry-service-release.spec.ts', 'notification-destinations-release.spec.ts'],
  timeout: 180_000,
  expect: { timeout: 3_000 },
  reporter: 'list',
  workers: 1,
  retries: 0,
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 720 },
    actionTimeout: 30_000,
    navigationTimeout: 30_000,
    launchOptions: chromiumPath === undefined ? undefined : { executablePath: chromiumPath },
  },
  webServer: [
    {
      command: `exec node e2e/start-product.mjs ${releasedPort} released ${releasedPersist}`,
      cwd: process.cwd(),
      url: `http://127.0.0.1:${releasedPort}/api/v1/service-release`,
      reuseExistingServer: false,
      timeout: 120_000,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
    },
    {
      command: `exec node e2e/start-product.mjs ${unreleasedPort} ${unreleasedState} ${unreleasedPersist}`,
      cwd: process.cwd(),
      url: `http://127.0.0.1:${unreleasedPort}/api/v1/service-release`,
      reuseExistingServer: false,
      timeout: 120_000,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
    },
  ],
});
