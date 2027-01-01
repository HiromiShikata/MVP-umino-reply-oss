import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, test } from '@playwright/test';
import { addedLinesOfDiff, scanLines } from '../scripts/check-forbidden-words';
import { crawlFromStart, uiSignIn } from './crawl';
import { withDatabaseSnapshot } from './database-snapshot.mjs';
import { forbiddenHitLine } from './forbidden-report.mjs';
import { r2BucketDirectories, scanR2Objects } from './forbidden-storage';
import { markNotRun, requiredEnvironment, seedAccount } from './helpers';

const historyHits = (repository: string, words: readonly string[]): string[] => {
  const output = execFileSync(
    'git',
    [
      'log',
      '--all',
      '--format=%x1e%H%n%B%x1f',
      '--patch',
      '--unified=0',
      '--no-color',
      '--no-ext-diff',
      '--full-history',
    ],
    { cwd: repository, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 },
  );
  const hits = [];
  for (const record of output.split('\u001e')) {
    const patchStart = record.indexOf('\u001f');
    if (patchStart === -1) continue;
    const commit = (record.slice(0, patchStart).split('\n', 1)[0] ?? '').trim().slice(0, 12);
    const lines = addedLinesOfDiff(record.slice(patchStart + 1));
    for (const hit of scanLines(lines, words)) {
      const match = /^(.*) line (\d+)$/.exec(hit.location);
      if (match) hits.push(forbiddenHitLine(`commit ${commit} ${match[1]}`, Number(match[2]), words));
    }
  }
  return hits;
};

const storedHits = (directories: readonly string[], wordsFile: string, words: readonly string[]): string[] =>
  directories.flatMap((directory) => {
    try {
      return execFileSync('grep', ['-r', '-H', '-a', '-i', '-n', '-F', '-f', wordsFile, directory], {
        encoding: 'utf8',
        maxBuffer: 1024 * 1024 * 256,
      })
        .split('\n')
        .flatMap((line) => {
          const match = /^(.*):(\d+):/.exec(line);
          return match ? [forbiddenHitLine(match[1] ?? '', Number(match[2]), words)] : [];
        });
    } catch (error) {
      if ((error as { status?: number }).status === 1) return [];
      throw new Error('stored-file scan failed');
    }
  });

const forbiddenWords = (): string[] => {
  const words = readFileSync(requiredEnvironment('ACCEPTANCE_FORBIDDEN_WORDS_FILE'), 'utf8')
    .split(/\r?\n/)
    .map((word) => word.trim())
    .filter(Boolean);
  expect(words.length).toBeGreaterThan(0);
  return words;
};

const repositoryRoot = (): string => process.env.ACCEPTANCE_REPO_DIR ?? process.cwd().replace(/\/acceptance$/, '');

test('forbidden words are absent from the whole history of every branch', async () => {
  const words = forbiddenWords();
  const hits = [...new Set(historyHits(repositoryRoot(), words))];
  for (const hit of hits) console.log(hit);
  console.log(`forbidden-word history: words=${words.length} hits=${hits.length}`);
  expect(hits.length).toBe(0);
});

const sqliteFilesUnder = (directory: string): string[] => {
  const found: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...sqliteFilesUnder(path));
    else if (entry.name.endsWith('.sqlite')) found.push(path);
  }
  return found;
};

const namesUnder = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? [entry.name, ...namesUnder(path)] : [entry.name];
  });

const containsWord = (text: string, words: readonly string[]): boolean => {
  const lowered = text.toLocaleLowerCase();
  return words.some((word) => lowered.includes(word.toLocaleLowerCase()));
};

const storeHits = (persistDirectory: string, words: readonly string[]): { hits: string[]; tables: number } => {
  const hits: string[] = [];
  let tables = 0;
  sqliteFilesUnder(persistDirectory).forEach((file) => {
    withDatabaseSnapshot(file, (copy) => {
      const database = new DatabaseSync(copy, { readOnly: true });
      try {
        const tableRows = database
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
          .all() as Array<{ name: string }>;
        tables += tableRows.length;
        for (const { name } of tableRows) {
          const rows = database.prepare(`SELECT * FROM "${name.replaceAll('"', '""')}"`).all() as Array<
            Record<string, unknown>
          >;
          for (const [rowIndex, row] of rows.entries()) {
            for (const value of Object.values(row)) {
              if (typeof value === 'string' && containsWord(value, words))
                hits.push(forbiddenHitLine(name, rowIndex + 1, words));
            }
          }
        }
      } finally {
        database.close();
      }
    });
  });
  for (const name of namesUnder(persistDirectory))
    if (containsWord(name, words)) hits.push(forbiddenHitLine(name, 1, words));
  return { hits, tables };
};

test('forbidden words are absent from every text column and every object name of the local stores', async () => {
  const words = forbiddenWords();
  const persistDirectory = requiredEnvironment('ACCEPTANCE_LOCAL_DB_DIR');
  const counts = storeHits(persistDirectory, words);
  for (const hit of counts.hits) console.log(hit);
  console.log(`forbidden-word local stores: words=${words.length} tables=${counts.tables} hits=${counts.hits.length}`);
  expect(counts.tables, 'tables read from the local stores').toBeGreaterThan(0);
  expect(counts.hits.length, 'forbidden words in local stores').toBe(0);
});

test('forbidden words are absent from stored files', async () => {
  const words = forbiddenWords();
  const persistDirectory = requiredEnvironment('ACCEPTANCE_LOCAL_DB_DIR');
  const required = [persistDirectory, join(repositoryRoot(), 'dist'), join(repositoryRoot(), 'wrangler.jsonc')];
  const optional = process.env.ACCEPTANCE_STORED_FILES_DIR ? [process.env.ACCEPTANCE_STORED_FILES_DIR] : [];
  for (const path of required) expect(existsSync(path), `${path} must exist for the stored-file check`).toBe(true);
  const stored = storedHits([...required, ...optional], requiredEnvironment('ACCEPTANCE_FORBIDDEN_WORDS_FILE'), words);
  const r2 = scanR2Objects(r2BucketDirectories(persistDirectory), words);
  for (const line of stored) console.log(line);
  for (const line of r2.hits) {
    const marker = line.endsWith(':key') ? ':key' : ':content';
    console.log(forbiddenHitLine(line.slice(0, -marker.length), 1, words));
  }
  console.log(`forbidden-word stored: words=${words.length} files=${stored.length} R2Objects=${r2.objectCount}`);
  expect(stored.length, 'forbidden words in stored files').toBe(0);
  expect(r2.hits, 'forbidden words in R2 object keys or blobs').toEqual([]);
  if (r2.objectCount === 0)
    markNotRun('the R2 scan found zero stored objects; the stored-object check cannot be judged');
  expect(r2.objectCount, 'stored R2 objects').toBeGreaterThan(0);
});

const renderedCheck = (role: 'owner' | 'superAdmin', baseName: string): void => {
  test(`forbidden words are absent from every rendered ${baseName} screen reached by pressing`, async ({ page }) => {
    const words = forbiddenWords();
    const hits: string[] = [];
    await uiSignIn(page, await seedAccount(role));
    const result = await crawlFromStart(page, 200, async (path) => {
      const bodyLines = (await page.locator('body').innerText()).split(/\r?\n/);
      const lines = bodyLines.map((text, index) => ({ location: `${path}:${index + 1}`, text }));
      for (const hit of scanLines(lines, words)) {
        const match = /^(.*):(\d+)$/.exec(hit.location);
        if (match) hits.push(forbiddenHitLine(match[1] ?? '', Number(match[2]), words));
      }
      for (const hit of new Set(hits)) console.log(hit);
    });
    console.log(
      `forbidden-word rendered screens: role=${role} reached=${result.reachedPatterns.size} hits=${hits.length}`,
    );
    expect(result.reachedPatterns.size, 'screens reached by pressing').toBeGreaterThan(0);
    expect(hits, 'screens showing a forbidden word').toEqual([]);
  });
};

renderedCheck('owner', 'owner');
renderedCheck('superAdmin', 'super administrator');

test('forbidden words are absent from the sign-in and visitor screens', async ({ page }) => {
  const words = forbiddenWords();
  const reportBodyHits = async (screen: string, body: string): Promise<string[]> => {
    const lines = body.split(/\r?\n/).map((text, index) => ({ location: `${screen}:${index + 1}`, text }));
    return scanLines(lines, words).flatMap((hit) => {
      const match = /^(.*):(\d+)$/.exec(hit.location);
      return match ? [forbiddenHitLine(match[1] ?? '', Number(match[2]), words)] : [];
    });
  };
  let server: Server | undefined;
  let restore: (() => Promise<void>) | undefined;
  try {
    await page.goto('/');
    const signInHits = await reportBodyHits('/', await page.locator('body').innerText());
    for (const hit of signInHits) console.log(hit);
    expect(signInHits).toEqual([]);
    await uiSignIn(page, await seedAccount('owner'));
    await page.locator('a[href="/settings/tenant"]').first().click();
    await page.waitForURL(/\/settings\/tenant$/);
    await page.locator('a[href="/settings/web"]').first().click();
    await page.waitForURL(/\/settings\/web$/);
    const embedCode = (await page.locator('pre').first().innerText()).trim();
    expect(embedCode, 'the web settings show the embed code').toContain('data-site-code=');
    const embedPage = await page.context().newPage();
    server = await new Promise<Server>((resolve) => {
      const created = createServer((_request, response) => {
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(`<!doctype html><html><body><h1>サイト</h1>${embedCode}</body></html>`);
      });
      created.listen(0, '127.0.0.1', () => resolve(created));
    });
    const address = server.address() as { port: number };
    const siteCode = /data-site-code="([^"]+)"/.exec(embedCode)?.[1];
    if (!siteCode) throw new Error('the embed code has no site code');
    await page.getByRole('button', { name: 'サイトを追加' }).click();
    await page.getByLabel('サイトの URL').fill(`http://localhost:${address.port}`);
    await page.getByRole('button', { name: '追加', exact: true }).click();
    await page.getByRole('button', { name: '保存' }).click();
    restore = async () => {
      await page.getByRole('button', { name: `http://localhost:${address.port} を削除` }).click();
      await page.getByRole('button', { name: '保存' }).click();
    };
    const frameResponses: string[] = [];
    embedPage.on('response', (response) => {
      if (response.url().includes(`/w/${siteCode}`)) frameResponses.push(`${response.status()} ${response.url()}`);
    });
    await embedPage.goto(`http://localhost:${address.port}/`);
    await expect.poll(() => embedPage.frames().some((frame) => frame.url().includes(`/w/${siteCode}`))).toBe(true);
    const visitorFrame = embedPage.frames().find((frame) => frame.url().includes(`/w/${siteCode}`));
    if (!visitorFrame) throw new Error('the embedding page did not open the visitor window');
    try {
      await expect
        .poll(async () =>
          (
            await visitorFrame
              .locator('body')
              .innerText()
              .catch(() => '')
          ).trim(),
        )
        .not.toBe('');
    } catch (error) {
      throw new Error(
        `the visitor widget frame stayed empty; network answers: ${frameResponses.join(', ') || 'none'}`,
        { cause: error },
      );
    }
    const visitorHits = await reportBodyHits(`/w/${siteCode}`, await visitorFrame.locator('body').innerText());
    for (const hit of visitorHits) console.log(hit);
    expect(visitorHits).toEqual([]);
    await embedPage.close();
  } finally {
    await restore?.();
    await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
  }
});
