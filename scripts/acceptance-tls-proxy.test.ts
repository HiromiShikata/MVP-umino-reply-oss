import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { request } from 'node:https';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const children: ChildProcess[] = [];

const listen = async (server: ReturnType<typeof createServer>) => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('server did not expose a port');
  return address.port;
};

const close = async (server: ReturnType<typeof createServer>) => {
  if (server.listening) server.close();
  await once(server, 'close').catch(() => undefined);
};

const freePort = async () => {
  const server = createServer();
  const port = await listen(server);
  await close(server);
  return port;
};

const stop = async (child: ChildProcess) => {
  if (child.exitCode === null) child.kill();
  if (child.exitCode === null) await once(child, 'exit').catch(() => undefined);
};

const requestThroughProxy = (port: number, body: string) =>
  new Promise<{ statusCode: number | undefined; headers: Record<string, string | string[] | undefined>; body: string }>(
    (resolveRequest, reject) => {
      const requestBody = Buffer.from(body);
      const proxyRequest = request(
        {
          hostname: 'localhost',
          port,
          path: '/forwarded?value=1',
          method: 'POST',
          rejectUnauthorized: false,
          headers: {
            'content-type': 'application/json',
            'content-length': requestBody.length,
          },
        },
        (response) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () =>
            resolveRequest({
              statusCode: response.statusCode,
              headers: response.headers,
              body: Buffer.concat(chunks).toString('utf8'),
            }),
          );
        },
      );
      proxyRequest.on('error', reject);
      proxyRequest.end(requestBody);
    },
  );

afterEach(async () => {
  for (const child of children.splice(0)) await stop(child);
});

describe('acceptance TLS proxy', () => {
  it('forwards HTTPS requests and response cookies to the local HTTP server', async () => {
    let receivedHost: string | undefined;
    let receivedPath: string | undefined;
    let receivedMethod: string | undefined;
    let receivedBody = '';
    const upstream = createServer((incoming: IncomingMessage, response: ServerResponse) => {
      receivedHost = incoming.headers.host;
      receivedPath = incoming.url;
      receivedMethod = incoming.method;
      const chunks: Buffer[] = [];
      incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
      incoming.on('end', () => {
        receivedBody = Buffer.concat(chunks).toString('utf8');
        response.writeHead(201, { 'set-cookie': 'session=accepted; Secure; HttpOnly', 'content-type': 'text/plain' });
        response.end('forwarded');
      });
    });
    const upstreamPort = await listen(upstream);
    const proxyPort = await freePort();
    const child = spawn(
      process.execPath,
      [resolve('acceptance/tls-proxy.mjs'), String(proxyPort), String(upstreamPort)],
      {
        cwd: process.cwd(),
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    children.push(child);

    try {
      let response: Awaited<ReturnType<typeof requestThroughProxy>> | undefined;
      let lastError: Error | undefined;
      for (let attempt = 0; attempt < 50; attempt += 1) {
        try {
          response = await requestThroughProxy(proxyPort, '{"ok":true}');
          break;
        } catch (error) {
          lastError = error instanceof Error ? error : new Error(String(error));
          await new Promise((done) => setTimeout(done, 100));
        }
      }
      if (response === undefined) throw lastError ?? new Error('proxy did not answer');

      expect(receivedHost).toBe(`localhost:${proxyPort}`);
      expect(receivedPath).toBe('/forwarded?value=1');
      expect(receivedMethod).toBe('POST');
      expect(receivedBody).toBe('{"ok":true}');
      expect(response.statusCode).toBe(201);
      expect(response.headers['set-cookie']).toEqual(['session=accepted; Secure; HttpOnly']);
      expect(response.body).toBe('forwarded');
    } finally {
      children.splice(children.indexOf(child), 1);
      await stop(child);
      await close(upstream);
    }
  });
});
