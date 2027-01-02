import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { measureFirstCharacter, nearestRank } from './speed';

const startStub = (firstCharacterDelayMs: number): Promise<{ server: Server; url: URL }> =>
  new Promise((resolve) => {
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
      setTimeout(() => {
        response.write('data: {"inquiryId":"inquiry-1","visitorToken":"token-1"}\n\n');
        response.write('data: {"text":"あ"}\n\n');
        setTimeout(
          () =>
            response.end(
              'data: {"message":{"id":"message-1","sender":"ai","body":"あの続きの回答","createdAt":"2026-01-01T00:00:00.000Z","citedKnowledgeTitles":[]},"handedOff":false}\n\n',
            ),
          1500,
        );
      }, firstCharacterDelayMs);
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({ server, url: new URL(`http://127.0.0.1:${address.port}/answer`) });
    });
  });

const sample = async (firstCharacterDelayMs: number, count: number): Promise<number[]> => {
  const { server, url } = await startStub(firstCharacterDelayMs);
  try {
    const measurements: number[] = [];
    for (let index = 0; index < count; index += 1) {
      measurements.push(await measureFirstCharacter(url, { method: 'POST', body: '{}' }));
    }
    return measurements;
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

const startFinishedOnlyStub = (firstCharacterDelayMs: number): Promise<{ server: Server; url: URL }> =>
  new Promise((resolve) => {
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
      response.write('data: {"inquiryId":"inquiry-1","visitorToken":"token-1"}\n\n');
      setTimeout(
        () =>
          response.end(
            'data: {"message":{"id":"message-1","sender":"ai","body":"固定の回答","createdAt":"2026-01-01T00:00:00.000Z","citedKnowledgeTitles":[]},"handedOff":false}\n\n',
          ),
        firstCharacterDelayMs,
      );
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({ server, url: new URL(`http://127.0.0.1:${address.port}/answer`) });
    });
  });

const startDelayedDeltaStub = (firstCharacterDelayMs: number): Promise<{ server: Server; url: URL }> =>
  new Promise((resolve) => {
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
      response.write('data: {"inquiryId":"inquiry-1","visitorToken":"token-1"}\n\n');
      setTimeout(() => {
        response.write('data: {"text":"遅れて届く回答"}\n\n');
        response.end(
          'data: {"message":{"id":"message-1","sender":"ai","body":"遅れて届く回答","createdAt":"2026-01-01T00:00:00.000Z","citedKnowledgeTitles":[]},"handedOff":false}\n\n',
        );
      }, firstCharacterDelayMs);
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({ server, url: new URL(`http://127.0.0.1:${address.port}/answer`) });
    });
  });

test('a stub that answers its first character after 300 ms passes the two-second rule', async () => {
  const measurements = await sample(300, 30);
  console.log(`stub 300ms samples: ${measurements.map((value) => Math.round(value)).join(' ')}`);
  const median = nearestRank(measurements, 50);
  expect(median).toBeGreaterThanOrEqual(290);
  expect(median).toBeLessThan(1000);
  expect(nearestRank(measurements, 90)).toBeLessThanOrEqual(2000);
});

test('a stub that answers its first character after 2500 ms fails the two-second rule', async () => {
  const measurements = await sample(2500, 5);
  expect(nearestRank(measurements, 90)).toBeGreaterThan(2000);
});

test('non-text events before a delayed answer do not pass the two-second rule', async () => {
  const { server, url } = await startDelayedDeltaStub(2500);
  try {
    const measurement = await measureFirstCharacter(url, { method: 'POST', body: '{}' });
    expect(measurement).toBeGreaterThanOrEqual(2500);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('a fixed reply without delta events is measured when its answer text arrives', async () => {
  const { server, url } = await startFinishedOnlyStub(2500);
  try {
    const measurement = await measureFirstCharacter(url, { method: 'POST', body: '{}' });
    expect(measurement).toBeGreaterThanOrEqual(2500);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
