import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [listenPort, targetPort] = process.argv.slice(2).map(Number);
if (!Number.isInteger(listenPort) || !Number.isInteger(targetPort) || listenPort <= 0 || targetPort <= 0)
  throw new Error('usage: node tls-proxy.mjs <listenPort> <targetPort>');

const certificateDirectory = mkdtempSync(join(tmpdir(), 'sample-kobo-tls-proxy-'));
const keyPath = join(certificateDirectory, 'key.pem');
const certificatePath = join(certificateDirectory, 'certificate.pem');
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-keyout',
    keyPath,
    '-out',
    certificatePath,
    '-days',
    '1',
    '-subj',
    '/CN=localhost',
    '-addext',
    'subjectAltName=DNS:localhost,IP:127.0.0.1',
  ],
  { stdio: 'ignore' },
);

const shutdown = () => rmSync(certificateDirectory, { recursive: true, force: true });
process.once('exit', shutdown);
process.once('SIGINT', () => process.exit(130));
process.once('SIGTERM', () => process.exit(143));

const server = createTlsServer(
  { key: readFileSync(keyPath), cert: readFileSync(certificatePath) },
  (incoming, response) => {
    const upstream = httpRequest(
      {
        hostname: '127.0.0.1',
        port: targetPort,
        method: incoming.method,
        path: incoming.url,
        headers: incoming.headers,
      },
      (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
      },
    );
    upstream.on('error', (error) => {
      if (!response.headersSent) response.writeHead(502, { 'content-type': 'text/plain' });
      response.end(error.message);
    });
    incoming.pipe(upstream);
  },
);

server.on('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});
server.listen(listenPort, '127.0.0.1');
