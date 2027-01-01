import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('node:child_process');
  vi.doUnmock('node:fs');
  vi.resetModules();
});

describe('seed-production', () => {
  it('does nothing when no target is named', async () => {
    const writes: string[] = [];
    const calls: unknown[][] = [];
    vi.doMock('node:fs', () => ({
      mkdirSync: () => undefined,
      writeFileSync: (path: string) => writes.push(path),
      unlinkSync: (path: string) => writes.push(`removed:${path}`),
    }));
    vi.doMock('node:child_process', () => ({
      execFileSync: (command: string, args: unknown[]) => calls.push([command, ...args]),
    }));
    const exit = vi.spyOn(process, 'exit').mockImplementation((status) => {
      throw { status };
    });
    const originalArguments = process.argv;
    process.argv = ['node', 'scripts/seed-production.ts'];
    try {
      await expect(import('./seed-production')).rejects.toMatchObject({ status: 0 });
    } finally {
      process.argv = originalArguments;
    }
    expect(exit).toHaveBeenCalledWith(0);
    expect(writes).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('rejects a target without all required values before writing or invoking wrangler', async () => {
    const writes: string[] = [];
    const calls: unknown[][] = [];
    vi.doMock('node:fs', () => ({
      mkdirSync: () => undefined,
      writeFileSync: (path: string) => writes.push(path),
      unlinkSync: (path: string) => writes.push(`removed:${path}`),
    }));
    vi.doMock('node:child_process', () => ({
      execFileSync: (command: string, args: unknown[]) => calls.push([command, ...args]),
    }));
    const exit = vi.spyOn(process, 'exit').mockImplementation((status) => {
      throw { status };
    });
    const originalArguments = process.argv;
    process.argv = ['node', 'scripts/seed-production.ts', '--target', 'local'];
    try {
      await expect(import('./seed-production')).rejects.toMatchObject({ status: 1 });
    } finally {
      process.argv = originalArguments;
    }
    expect(exit).toHaveBeenCalledWith(1);
    expect(writes).toEqual([]);
    expect(calls).toEqual([]);
    expect(existsSync('.local/seed-local.sql')).toBe(false);
  });

  it('rejects production when the inquiry service is not released', async () => {
    const writes: string[] = [];
    const calls: unknown[][] = [];
    const errors: string[] = [];
    vi.doMock('node:fs', () => ({
      chmodSync: () => undefined,
      mkdirSync: () => undefined,
      readFileSync: () => '{"env":{"production":{"vars":{"INQUIRY_SERVICE_STATE":"unreleased"}}}}',
      writeFileSync: (path: string) => writes.push(path),
      unlinkSync: (path: string) => writes.push(`removed:${path}`),
    }));
    vi.doMock('node:child_process', () => ({
      execFileSync: (command: string, args: unknown[]) => calls.push([command, ...args]),
    }));
    vi.spyOn(console, 'error').mockImplementation((message: string) => errors.push(message));
    const exit = vi.spyOn(process, 'exit').mockImplementation((status) => {
      throw { status };
    });
    const originalArguments = process.argv;
    process.argv = [
      'node',
      'scripts/seed-production.ts',
      '--target',
      'production',
      '--superadmin-email',
      'superadmin@example.test',
      '--owner-email',
      'owner@example.test',
      '--web-origin',
      'https://app.example.test',
      '--public-base-url',
      'https://api.example.test',
    ];
    try {
      await expect(import('./seed-production')).rejects.toMatchObject({ status: 1 });
    } finally {
      process.argv = originalArguments;
    }
    expect(exit).toHaveBeenCalledWith(1);
    expect(errors.some((message) => message.includes('INQUIRY_SERVICE_STATE'))).toBe(true);
    expect(writes).toEqual([]);
    expect(calls).toEqual([]);
  });
});
