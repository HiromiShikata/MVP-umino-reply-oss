import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/contract/v1/breakingChanges';
import '../src/contract/v1/endpoints';

const execFileSyncMock = vi.hoisted(() => vi.fn());

vi.mock('node:child_process', () => ({ execFileSync: execFileSyncMock }));

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const contractFile = 'src/contract/v1/endpoints.ts';
const contract = readFileSync(join(repositoryRoot, contractFile));

type ContractCheckCase = {
  baseRef: string;
  status: number;
  stdout: string;
  stderr: string;
  error: string | null;
};

const testCases: ContractCheckCase[] = [
  {
    baseRef: 'base-no-contract',
    status: 0,
    stdout: 'base-no-contract has no src/contract/v1/endpoints.ts; nothing to compare.',
    stderr: '',
    error: null,
  },
  {
    baseRef: 'base-compatible',
    status: 0,
    stdout: 'No breaking change against base-compatible.',
    stderr: '',
    error: null,
  },
  {
    baseRef: 'base-breaking',
    status: 1,
    stdout: '',
    stderr: 'Breaking changes against base-breaking:',
    error: null,
  },
  {
    baseRef: 'unknown-base',
    status: 0,
    stdout: '',
    stderr: '',
    error: 'unknown base ref',
  },
];

describe('check-contract', () => {
  afterEach(() => {
    execFileSyncMock.mockReset();
  });

  it.each(testCases)('reports the $baseRef contract comparison outcome', async (testCase) => {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const baseRefs: string[] = [];
    const originalArgv = process.argv;
    const originalExitCode = process.exitCode;
    const log = vi.spyOn(console, 'log').mockImplementation((...args) => stdout.push(args.join(' ')));
    const error = vi.spyOn(console, 'error').mockImplementation((...args) => stderr.push(args.join(' ')));

    execFileSyncMock.mockImplementation((command: string, args: string[]) => {
      expect(command).toBe('git');
      const operation = args[0];
      const baseRef = operation === 'ls-tree' ? args[2] : args[1]?.split(':')[0];
      expect(operation).toMatch(/^(ls-tree|show)$/);
      expect(baseRef).toBeDefined();
      baseRefs.push(baseRef as string);

      if (testCase.error) {
        throw new Error(testCase.error);
      }
      if (operation === 'ls-tree') {
        return testCase.baseRef === 'base-no-contract' ? '' : `${contractFile}\n`;
      }
      return testCase.baseRef === 'base-breaking'
        ? Buffer.from(contract.toString().replace("path: '/session',", "path: '/session-broken',"))
        : contract;
    });

    try {
      process.argv = [...originalArgv.slice(0, 2), testCase.baseRef];
      process.exitCode = undefined;
      vi.resetModules();

      if (testCase.error) {
        await expect(import('./check-contract.ts')).rejects.toThrow(testCase.error);
      } else {
        await import('./check-contract.ts');
      }

      expect(process.exitCode).toBe(testCase.status === 1 ? 1 : undefined);
      expect(stdout.join('\n')).toBe(testCase.stdout);
      expect(stderr.join('\n')).toContain(testCase.stderr);
      expect(baseRefs).toContain(testCase.baseRef);
    } finally {
      process.argv = originalArgv;
      process.exitCode = originalExitCode;
      log.mockRestore();
      error.mockRestore();
    }
  });
});
