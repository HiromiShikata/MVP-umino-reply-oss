import { type ChildProcessByStdio, spawn } from 'node:child_process';
import { once } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';

const children: ChildProcessByStdio<null, Readable, Readable>[] = [];

const listen = async (server: ReturnType<typeof createServer>) => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('upstream did not expose a port');
  return address.port;
};

const close = async (server: ReturnType<typeof createServer>) => {
  if (server.listening) server.close();
  await once(server, 'close').catch(() => undefined);
};

const startFakeRealtimeServer = async (forwardBase: string) => {
  const child = spawn(process.execPath, [resolve('acceptance/phone-simulator/fake-realtime-server.mjs')], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      FAKE_REALTIME_PORT: '0',
      FAKE_REALTIME_KEY: 'test-key',
      FAKE_REALTIME_LOG: '',
      FAKE_REALTIME_FORWARD_HTTP_BASE: forwardBase,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  let output = '';
  return new Promise<{ child: ChildProcessByStdio<null, Readable, Readable>; port: number }>(
    (resolveServer, reject) => {
      const timer = setTimeout(() => reject(new Error(`server did not start: ${output}`)), 5_000);
      child.stdout.on('data', (chunk) => {
        output += String(chunk);
        const match = /fake realtime server on http:\/\/127\.0\.0\.1:(\d+)/.exec(output);
        if (match !== null) {
          clearTimeout(timer);
          resolveServer({ child, port: Number(match[1]) });
        }
      });
      child.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.once('exit', (code) => {
        if (code !== null && output === '') {
          clearTimeout(timer);
          reject(new Error(`server exited before start: ${code}`));
        }
      });
    },
  );
};

const stop = async (child: ChildProcessByStdio<null, Readable, Readable>) => {
  if (child.exitCode === null) child.kill();
  if (child.exitCode === null) await once(child, 'exit').catch(() => undefined);
};

afterEach(async () => {
  for (const child of children.splice(0)) await stop(child);
});

describe('fake realtime HTTP forwarding', () => {
  it('forwards authorization and body and returns the upstream response', async () => {
    let receivedAuthorization: string | undefined;
    let receivedBody = '';
    const upstream = createServer((request: IncomingMessage, response: ServerResponse) => {
      receivedAuthorization = request.headers.authorization;
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        receivedBody = Buffer.concat(chunks).toString('utf8');
        response.writeHead(207, { 'content-type': 'application/custom+json' });
        response.end('{"upstream":true}');
      });
    });
    const upstreamPort = await listen(upstream);
    const fake = await startFakeRealtimeServer(`http://127.0.0.1:${upstreamPort}`);
    const requestBody = JSON.stringify({ model: 'test-model', input: [{ role: 'user', content: 'hello' }] });

    try {
      const response = await fetch(`http://127.0.0.1:${fake.port}/v1/responses`, {
        method: 'POST',
        headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
        body: requestBody,
      });

      expect(receivedAuthorization).toBe('Bearer x');
      expect(receivedBody).toBe(requestBody);
      expect(response.status).toBe(207);
      expect(response.headers.get('content-type')).toBe('application/custom+json');
      expect(await response.text()).toBe('{"upstream":true}');
    } finally {
      children.splice(children.indexOf(fake.child), 1);
      await stop(fake.child);
      await close(upstream);
    }
  });

  it('returns 502 and stays alive when the forward target is unreachable', async () => {
    const unavailableTarget = createServer();
    const unavailablePort = await listen(unavailableTarget);
    await close(unavailableTarget);
    const fake = await startFakeRealtimeServer(`http://127.0.0.1:${unavailablePort}`);

    const request = () =>
      fetch(`http://127.0.0.1:${fake.port}/v1/responses`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'test-model' }),
      });

    const firstResponse = await request();
    const secondResponse = await request();

    expect(firstResponse.status).toBe(502);
    expect(secondResponse.status).toBe(502);
  });
});
