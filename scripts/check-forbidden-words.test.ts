import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addedLinesOfDiff, commitMessageLines, parseForbiddenWords, scanLines } from './check-forbidden-words';

const repositoryRoot = resolve(import.meta.dirname, '..');
const scriptRunner = join(repositoryRoot, 'node_modules/.bin/tsx');
const scriptPath = join(repositoryRoot, 'scripts/check-forbidden-words.ts');

type CheckResult = {
  status: number | null;
  stdout: string;
  stderr: string;
};

const createRepository = () => {
  const root = mkdtempSync(join(tmpdir(), 'check-forbidden-words-'));
  const repository = join(root, 'repository');
  mkdirSync(repository);
  execFileSync('git', ['init', '-q'], { cwd: repository });
  execFileSync('git', ['config', 'user.name', 'SampleKoboBot'], { cwd: repository });
  execFileSync('git', ['config', 'user.email', 'bot@sample-kobo.example.com'], { cwd: repository });
  execFileSync('git', ['config', 'core.hooksPath', '/dev/null'], { cwd: repository });
  return { root, repository };
};

const commitFile = (repository: string, filePath: string, content: string, message: string) => {
  const absolutePath = join(repository, filePath);
  mkdirSync(resolve(absolutePath, '..'), { recursive: true });
  writeFileSync(absolutePath, content);
  execFileSync('git', ['add', '--all'], { cwd: repository });
  execFileSync('git', ['commit', '-m', message], { cwd: repository });
};

const runCheck = (repository: string, words: string[], directories: string[] = [], unset = false): CheckResult => {
  const environment = { ...process.env };
  if (unset) {
    delete environment.FORBIDDEN_WORDS;
  } else {
    environment.FORBIDDEN_WORDS = words.join('\n');
  }
  const result = spawnSync(scriptRunner, [scriptPath, ...directories], {
    cwd: repository,
    encoding: 'utf8',
    env: environment,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
};

const expectMaskedHit = (result: CheckResult, word: string) => {
  expect(result.status).toBe(1);
  expect(`${result.stdout}${result.stderr}`).not.toContain(word);
  expect(result.stderr).toMatch(/forbidden word #1 found at /);
};

describe('check-forbidden-words', () => {
  it.each([
    { name: 'blank lines are ignored', list: 'alpha\n\n  beta  \r\n', expected: ['alpha', 'beta'] },
    { name: 'empty list yields no words', list: '\n', expected: [] },
  ])('parseForbiddenWords: $name', ({ list, expected }) => {
    expect(parseForbiddenWords(list)).toEqual(expected);
  });

  it.each([
    { name: 'match in one line', text: 'x zzprobeword y', expected: [{ location: 'a.ts line 1', wordNumber: 2 }] },
    { name: 'case-insensitive match', text: 'ZZPROBEWORD', expected: [{ location: 'a.ts line 1', wordNumber: 2 }] },
    { name: 'no match', text: 'nothing here', expected: [] },
  ])('scanLines: $name', ({ text, expected }) => {
    const hits = scanLines([{ location: 'a.ts line 1', text }], ['qqnotthere', 'zzprobeword']);
    expect(hits).toEqual(expected);
  });

  it('reports only file, line and word number, never the word itself', () => {
    const hits = scanLines([{ location: 'b.ts line 3', text: 'zzprobeword' }], ['zzprobeword']);
    expect(JSON.stringify(hits)).not.toContain('zzprobeword');
    expect(hits).toEqual([{ location: 'b.ts line 3', wordNumber: 1 }]);
  });

  it('takes added lines with their new-file line numbers from a diff', () => {
    const diff = [
      'diff --git a/c.ts b/c.ts',
      '--- a/c.ts',
      '+++ b/c.ts',
      '@@ -4,0 +5,2 @@',
      '+first added',
      '+second added',
      '-removed',
    ].join('\n');
    expect(addedLinesOfDiff(diff)).toEqual([
      { location: 'c.ts line 5', text: 'first added' },
      { location: 'c.ts line 6', text: 'second added' },
    ]);
  });

  it('takes commit message lines', () => {
    const log = '\u001eabcdef1234567890\nfirst subject\nsecond line';
    expect(commitMessageLines(log)).toEqual([
      { location: 'commit abcdef123456 message line 1', text: 'first subject' },
      { location: 'commit abcdef123456 message line 2', text: 'second line' },
    ]);
  });

  it.each([
    {
      name: 'a word removed in a later commit',
      setup: (repository: string) => {
        commitFile(repository, 'history.txt', 'zzprobeword\n', 'add history fixture');
        writeFileSync(join(repository, 'history.txt'), 'removed\n');
        execFileSync('git', ['add', '--all'], { cwd: repository });
        execFileSync('git', ['commit', '-m', 'remove history fixture'], { cwd: repository });
      },
      directories: [],
    },
    {
      name: 'a word in a commit message',
      setup: (repository: string) => commitFile(repository, 'message.txt', 'clean\n', 'zzprobeword commit message'),
      directories: [],
    },
    {
      name: 'a word in a tracked file before the latest commit',
      setup: (repository: string) => {
        commitFile(repository, 'tracked.txt', 'zzprobeword\n', 'add tracked fixture');
        commitFile(repository, 'latest.txt', 'latest\n', 'latest commit');
      },
      directories: [],
    },
    {
      name: 'a word in untracked public output',
      setup: (repository: string) => {
        commitFile(repository, 'tracked.txt', 'clean\n', 'add tracked fixture');
        const outputFile = join(repository, 'public-output', 'assets', 'index.html');
        mkdirSync(resolve(outputFile, '..'), { recursive: true });
        writeFileSync(outputFile, 'zzprobeword\n');
      },
      directories: ['public-output'],
    },
    {
      name: 'a word in a tracked file name',
      setup: (repository: string) => commitFile(repository, 'zzprobeword-name.txt', 'clean\n', 'add named fixture'),
      directories: [],
    },
  ])('fails for $name without exposing the word', ({ setup, directories }) => {
    const { root, repository } = createRepository();
    try {
      setup(repository);
      expectMaskedHit(runCheck(repository, ['zzprobeword'], directories), 'zzprobeword');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('passes a clean repository', () => {
    const { root, repository } = createRepository();
    try {
      commitFile(repository, 'clean.txt', 'clean\n', 'clean commit');
      const result = runCheck(repository, ['zzprobeword']);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('forbidden words check passed');
      expect(result.stderr).toBe('');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it.each([
    { name: 'a missing public output directory', directories: ['missing-output'], words: ['zzprobeword'] },
    { name: 'an empty forbidden word list', directories: [], words: [] },
    { name: 'an unset forbidden word list', directories: [], words: ['zzprobeword'], unset: true },
  ])('fails closed for $name', ({ directories, words, unset }) => {
    const { root, repository } = createRepository();
    try {
      commitFile(repository, 'clean.txt', 'clean\n', 'clean commit');
      const result = runCheck(repository, words, directories, unset);
      expect(result.status).toBe(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('fails closed for a shallow clone', () => {
    const { root, repository } = createRepository();
    const shallowRepository = join(root, 'shallow');
    try {
      commitFile(repository, 'clean.txt', 'clean\n', 'first commit');
      commitFile(repository, 'latest.txt', 'latest\n', 'second commit');
      execFileSync('git', ['clone', '-q', '--depth', '1', `file://${repository}`, shallowRepository]);
      const result = runCheck(shallowRepository, ['zzprobeword']);
      expect(result.status).toBe(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
