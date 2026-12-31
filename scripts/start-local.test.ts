import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ calls: [] as unknown[][], on: vi.fn() }));

vi.mock('node:child_process', () => ({
  execFileSync: (command: string, args: unknown[]) => state.calls.push([command, ...args]),
  spawn: (command: string, args: unknown[]) => {
    state.calls.push([command, ...args]);
    return { on: state.on };
  },
}));

afterEach(() => {
  state.calls.length = 0;
  state.on.mockClear();
  vi.resetModules();
});

describe('start-local', () => {
  it('builds, migrates, seeds, and then starts the local server in order', async () => {
    vi.resetModules();
    await import('./start-local.mjs' as string);
    expect(state.calls).toEqual([
      ['npx', 'vite', 'build'],
      ['npx', 'wrangler', 'd1', 'migrations', 'apply', 'sample-kobo-reply', '--local'],
      ['npx', 'tsx', 'scripts/seed-local.ts', '--local'],
      [
        'npx',
        'wrangler',
        'dev',
        '--port',
        '8787',
        '--local-protocol',
        'http',
        '--var',
        'PUBLIC_BASE_URL:http://localhost:8787',
        '--var',
        'INQUIRY_SERVICE_STATE:released',
      ],
    ]);
    expect(state.on).toHaveBeenCalledWith('exit', expect.any(Function));
  });
});
