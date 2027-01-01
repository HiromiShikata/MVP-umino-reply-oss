import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDirty, parseTestList, pendingChecks, recordFileName, selectDiffBase, staticChecks } from './push-checks.ts';

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('node:child_process');
  vi.doUnmock('node:fs');
  vi.resetModules();
});

describe('static push checks', () => {
  it('selects node, web, and lint checks from changed and present files', () => {
    expect(
      staticChecks(
        [
          'tsconfig.json',
          'tsconfig.web.json',
          'src/contract/api.ts',
          'src/domain/model.ts',
          'web/app.tsx',
          'scripts/check.ts',
          'README.md',
          'deleted.ts',
        ],
        [
          'tsconfig.json',
          'tsconfig.web.json',
          'src/contract/api.ts',
          'src/domain/model.ts',
          'web/app.tsx',
          'scripts/check.ts',
          'README.md',
        ],
      ),
    ).toEqual([
      { name: 'typecheck:tsconfig.json', args: ['tsc', '--noEmit', '-p', 'tsconfig.json'] },
      { name: 'typecheck:tsconfig.web.json', args: ['tsc', '--noEmit', '-p', 'tsconfig.web.json'] },
      {
        name: 'lint',
        args: [
          'biome',
          'check',
          'tsconfig.json',
          'tsconfig.web.json',
          'src/contract/api.ts',
          'src/domain/model.ts',
          'web/app.tsx',
          'scripts/check.ts',
          'README.md',
        ],
      },
    ]);
    expect(staticChecks(['README.md', 'deleted.ts'], [])).toEqual([]);
    expect(staticChecks(['src/contract/api.ts'], [])).toEqual([
      { name: 'typecheck:tsconfig.json', args: ['tsc', '--noEmit', '-p', 'tsconfig.json'] },
      { name: 'typecheck:tsconfig.web.json', args: ['tsc', '--noEmit', '-p', 'tsconfig.web.json'] },
    ]);
  });

  it('keeps only required checks pending and preserves their order', () => {
    expect(
      pendingChecks(['typecheck:tsconfig.json', 'lint', 'typecheck:tsconfig.web.json'], ['lint', 'unrelated']),
    ).toEqual(['typecheck:tsconfig.json', 'typecheck:tsconfig.web.json']);
    expect(pendingChecks(['lint'], ['lint'])).toEqual([]);
  });

  it('selects the first available diff base and rejects no base', () => {
    expect(selectDiffBase({ publishedBase: 'published', upstreamBase: 'upstream', mainBase: 'main' })).toBe(
      'published',
    );
    expect(selectDiffBase({ publishedBase: null, upstreamBase: 'upstream', mainBase: 'main' })).toBe('upstream');
    expect(selectDiffBase({ publishedBase: null, upstreamBase: null, mainBase: 'main' })).toBe('main');
    expect(() => selectDiffBase({ publishedBase: null, upstreamBase: null, mainBase: null })).toThrow();
  });

  it('keys record files by both tree and diff base', () => {
    expect(recordFileName('tree', 'base')).toBe(recordFileName('tree', 'base'));
    expect(recordFileName('tree', 'base')).not.toBe(recordFileName('other-tree', 'base'));
    expect(recordFileName('tree', 'base')).not.toBe(recordFileName('tree', 'other-base'));
  });

  it('detects dirty porcelain output', () => {
    expect(isDirty('')).toBe(false);
    expect(isDirty(' M scripts/push-checks.ts\n')).toBe(true);
    expect(isDirty('?? new-file\n')).toBe(true);
  });

  it('normalizes vitest file listings and excludes d1 tests', () => {
    expect(
      parseTestList(
        '[node] scripts/a.test.ts\nweb/a.test.ts\nscripts/a.test.ts\nweb/skip.d1.test.ts\n\n[node] scripts/b.test.ts\n',
      ),
    ).toEqual(['scripts/a.test.ts', 'web/a.test.ts', 'scripts/b.test.ts']);
  });
});

describe('pre-push hook', () => {
  it.each([
    { name: 'blocks a failed check', childStatus: 1, dirty: false, expectedOutput: 'push blocked', expectedSpawns: 1 },
    { name: 'accepts a passing check', childStatus: 0, dirty: false, expectedOutput: '', expectedSpawns: 1 },
    {
      name: 'refuses a dirty working tree without running checks',
      childStatus: 0,
      dirty: true,
      expectedOutput: 'working tree is dirty',
      expectedSpawns: 0,
    },
  ])('$name', async ({ childStatus, dirty, expectedOutput, expectedSpawns }) => {
    const result = await runCheckPush({ childStatus, dirty });
    expect(result.exitStatus).toBe(expectedSpawns === 0 || childStatus === 1 ? 1 : 0);
    expect(result.output).toContain(expectedOutput);
    expect(result.spawnCount).toBe(expectedSpawns);
  });

  it('accepts a deletion-only push without running checks', async () => {
    const result = await runCheckPush({
      childStatus: 0,
      input:
        '(delete) 0000000000000000000000000000000000000000 refs/heads/gone 1111111111111111111111111111111111111111\n',
    });
    expect(result.exitStatus).toBe(0);
    expect(result.spawnCount).toBe(0);
  });
});

const runCheckPush = async ({
  childStatus,
  dirty = false,
  input = 'refs/heads/feature local-sha refs/remotes/main remote-sha\n',
}: {
  childStatus: number;
  dirty?: boolean;
  input?: string;
}) => {
  const output: string[] = [];
  let spawnCount = 0;
  const exit = vi.spyOn(process, 'exit').mockImplementation((status) => {
    throw { status };
  });
  vi.spyOn(console, 'log').mockImplementation((message: string) => output.push(message));
  vi.spyOn(console, 'error').mockImplementation((message: string) => output.push(message));
  vi.doMock('node:fs', () => ({
    existsSync: () => false,
    mkdirSync: () => undefined,
    readFileSync: (path: string | number) => (path === 0 ? input : '{}'),
    writeFileSync: () => undefined,
  }));
  vi.doMock('node:child_process', () => ({
    execFileSync: (_command: string, args: string[]) => {
      if (args[0] === 'rev-parse' && args[1] === '--verify') throw new Error('missing ref');
      if (args[0] === 'merge-base') return 'base';
      if (args[0] === 'rev-parse' && args[1]?.endsWith('^{tree}')) return 'tree';
      if (args[0] === 'diff') return 'changed.ts';
      if (args[0] === 'rev-parse' && args[1] === '--git-path') return 'push-checks';
      if (args[0] === 'status') return dirty ? ' M changed.ts' : '';
      throw new Error(`unexpected git call: ${args.join(' ')}`);
    },
    spawn: () => {
      spawnCount += 1;
      const child = new EventEmitter() as EventEmitter & { stdout: EventEmitter };
      child.stdout = new EventEmitter();
      queueMicrotask(() => child.emit('close', childStatus));
      return child;
    },
  }));
  const originalArguments = process.argv;
  process.argv = ['node', 'scripts/check-push.ts', '--hook'];
  try {
    vi.resetModules();
    await import('./check-push');
  } catch (error) {
    expect(error).toMatchObject({ status: childStatus === 1 || dirty ? 1 : undefined });
  } finally {
    process.argv = originalArguments;
  }
  return { exitStatus: exit.mock.calls[0]?.[0] ?? 0, output: output.join('\n'), spawnCount };
};
