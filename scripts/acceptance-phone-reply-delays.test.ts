import { type ChildProcessByStdio, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { mapAtMost, replyDelaysByConnection } from '../acceptance/phone-simulator/reply-delays.mjs';

describe('reply delay utilities', () => {
  it('calculates delays only within each connection in completion order', () => {
    const entries = [
      { at: '2026-01-01T00:00:00.000Z', connection: 1, direction: 'out', type: 'input_audio_buffer.speech_started' },
      { at: '2026-01-01T00:00:00.100Z', connection: 2, direction: 'out', type: 'input_audio_buffer.speech_started' },
      { at: '2026-01-01T00:00:00.050Z', connection: 1, direction: 'out', type: 'input_audio_buffer.speech_stopped' },
      { at: '2026-01-01T00:00:00.100Z', connection: 2, direction: 'out', type: 'input_audio_buffer.speech_stopped' },
      { at: '2026-01-01T00:00:00.333Z', connection: 2, direction: 'out', type: 'response.output_audio.delta' },
      { at: '2026-01-01T00:00:00.201Z', connection: 1, direction: 'out', type: 'response.output_audio.delta' },
      { at: '2026-01-01T00:00:01.000Z', connection: 1, direction: 'in', type: 'response.output_audio.delta' },
      { at: '2026-01-01T00:00:02.000Z', connection: 1, direction: 'out', type: 'response.output_audio.delta' },
    ];

    expect(replyDelaysByConnection(entries)).toEqual([233, 151]);
  });

  it('rounds delays and ignores entries without a matching connection or event direction', () => {
    const entries = [
      { at: '2026-01-01T00:00:00.000Z', connection: 7, direction: 'in', type: 'input_audio_buffer.speech_stopped' },
      { at: '2026-01-01T00:00:00.010Z', connection: 7, direction: 'out', type: 'response.output_audio.delta' },
      { at: '2026-01-01T00:00:01.000Z', connection: 8, direction: 'out', type: 'input_audio_buffer.speech_stopped' },
      { at: '2026-01-01T00:00:01.010Z', connection: 9, direction: 'out', type: 'response.output_audio.delta' },
      { at: '2026-01-01T00:00:02.000Z', connection: 8, direction: 'out', type: 'response.output_audio.delta' },
      { at: '2026-01-01T00:00:03.000Z', connection: 8, direction: 'out', type: 'input_audio_buffer.speech_stopped' },
      { at: '2026-01-01T00:00:03.011Z', connection: 8, direction: 'out', type: 'response.output_audio.delta' },
    ];

    expect(replyDelaysByConnection(entries)).toEqual([1000, 11]);
  });

  it('measures from speech stopped when speech started was three seconds earlier', () => {
    const entries = [
      { at: '2026-01-01T00:00:00.000Z', connection: 10, direction: 'out', type: 'input_audio_buffer.speech_started' },
      { at: '2026-01-01T00:00:03.000Z', connection: 10, direction: 'out', type: 'input_audio_buffer.speech_stopped' },
      { at: '2026-01-01T00:00:03.500Z', connection: 10, direction: 'out', type: 'response.output_audio.delta' },
    ];

    expect(replyDelaysByConnection(entries)).toEqual([500]);
  });

  it('does not calculate a delay when speech stopped is absent', () => {
    const entries = [
      { at: '2026-01-01T00:00:00.000Z', connection: 11, direction: 'out', type: 'input_audio_buffer.speech_started' },
      { at: '2026-01-01T00:00:00.500Z', connection: 11, direction: 'out', type: 'response.output_audio.delta' },
    ];

    expect(replyDelaysByConnection(entries)).toEqual([]);
  });

  it('runs at most the requested number of operations while preserving item order', async () => {
    let running = 0;
    let maximumRunning = 0;
    const results = await mapAtMost([1, 2, 3, 4, 5], 2, async (item) => {
      running += 1;
      maximumRunning = Math.max(maximumRunning, running);
      await new Promise((resolveOperation) => setTimeout(resolveOperation, item === 1 ? 15 : 1));
      running -= 1;
      return item * 10;
    });

    expect(results).toEqual([10, 20, 30, 40, 50]);
    expect(maximumRunning).toBeLessThanOrEqual(2);
  });

  it('rejects when an operation rejects', async () => {
    await expect(
      mapAtMost(['ok', 'bad', 'later'], 2, async (item) => {
        if (item === 'bad') throw new Error('operation failed');
        return item;
      }),
    ).rejects.toThrow('operation failed');
  });
});

type Child = ChildProcessByStdio<null, Readable, Readable>;

const startServer = async (logPath: string) => {
  const child = spawn(process.execPath, [resolve('acceptance/phone-simulator/fake-realtime-server.mjs')], {
    cwd: process.cwd(),
    env: { ...process.env, FAKE_REALTIME_PORT: '0', FAKE_REALTIME_LOG: logPath, FAKE_REALTIME_KEY: 'test-key' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  const port = await new Promise<number>((resolvePort, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not start: ${output}`)), 20_000);
    child.stdout.on('data', (chunk) => {
      output += String(chunk);
      const match = /fake realtime server on http:\/\/127\.0\.0\.1:(\d+)/.exec(output);
      if (match !== null) {
        clearTimeout(timer);
        resolvePort(Number(match[1]));
      }
    });
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
  return { child, port };
};

const stopServer = async (child: Child) => {
  if (child.exitCode === null) child.kill();
  if (child.exitCode === null) await once(child, 'exit').catch(() => undefined);
};

describe('fake realtime connection logging', () => {
  it('assigns distinct connection numbers to websocket log entries', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'acceptance-phone-reply-delays-'));
    const logPath = join(directory, 'realtime.log');
    writeFileSync(logPath, '');
    let child: Child | undefined;
    let port = 0;
    try {
      ({ child, port } = await startServer(logPath));
      const sockets = [1, 2].map(
        () =>
          new WebSocket(`ws://127.0.0.1:${port}/v1/realtime`, {
            headers: { Authorization: 'Bearer test-key' },
          }),
      );
      await Promise.all(sockets.map((socket) => once(socket, 'open')));
      await Promise.all(
        sockets.map(
          (socket) =>
            new Promise<void>((resolveClose) => {
              socket.once('close', resolveClose);
              socket.close();
            }),
        ),
      );
      const entries = readFileSync(logPath, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { connection?: number; event?: string });
      expect(entries).toHaveLength(2);
      expect(entries.every((entry) => typeof entry.connection === 'number')).toBe(true);
      expect(new Set(entries.map((entry) => entry.connection)).size).toBe(2);
    } finally {
      if (child !== undefined) await stopServer(child);
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
