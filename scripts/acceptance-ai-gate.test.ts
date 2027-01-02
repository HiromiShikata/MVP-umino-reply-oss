import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import { openAIResponsesAnswerEngine } from '../src/adapter/answer/OpenAIResponsesAnswerEngine';
import type { AnswerEngineEvent, AnswerEngineRequest } from '../src/domain/usecase/adapter-interface/AnswerEnginePort';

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

const collect = async (stream: AsyncIterable<AnswerEngineEvent>) => {
  const events: AnswerEngineEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
};

const request: AnswerEngineRequest = {
  question: 'Who is the company representative?',
  documents: [{ id: 'K03', title: 'Company representative', body: 'The company representative is Kai Minato.' }],
  conversation: [],
};

describe('acceptance AI gate', () => {
  it('forwards method, path, headers, body, status, headers, and body unchanged', async () => {
    let receivedMethod = '';
    let receivedPath = '';
    let receivedHeaders: IncomingMessage['headers'] = {};
    let receivedBody = '';
    const upstream = createServer((incoming, outgoing: ServerResponse) => {
      receivedMethod = incoming.method ?? '';
      receivedPath = incoming.url ?? '';
      receivedHeaders = incoming.headers;
      const chunks: Buffer[] = [];
      incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
      incoming.on('end', () => {
        receivedBody = Buffer.concat(chunks).toString('utf8');
        outgoing.writeHead(207, { 'content-type': 'application/custom+json', 'x-upstream': 'yes' });
        outgoing.end('{"forwarded":true}');
      });
    });
    const upstreamPort = await listen(upstream);
    const { startAiGate } = await import('../acceptance/ai-gate.mjs');
    const gate = await startAiGate({ forwardBaseUrl: `http://127.0.0.1:${upstreamPort}` });

    try {
      const body = '{"question":"hello"}';
      const response = await fetch(`${gate.url}/custom/path?case=forward`, {
        method: 'PATCH',
        headers: { authorization: 'Bearer test', 'content-type': 'application/json', 'x-test-header': 'kept' },
        body,
      });

      expect(receivedMethod).toBe('PATCH');
      expect(receivedPath).toBe('/custom/path?case=forward');
      expect(receivedHeaders.authorization).toBe('Bearer test');
      expect(receivedHeaders['x-test-header']).toBe('kept');
      expect(receivedBody).toBe(body);
      expect(response.status).toBe(207);
      expect(response.headers.get('content-type')).toBe('application/custom+json');
      expect(response.headers.get('x-upstream')).toBe('yes');
      expect(await response.text()).toBe('{"forwarded":true}');
    } finally {
      await gate.close();
      await close(upstream);
    }
  });

  it('returns 502 for an unreachable target and remains available', async () => {
    const unavailable = createServer();
    const unavailablePort = await listen(unavailable);
    await close(unavailable);
    const { startAiGate } = await import('../acceptance/ai-gate.mjs');
    const gate = await startAiGate({ forwardBaseUrl: `http://127.0.0.1:${unavailablePort}` });

    try {
      const first = await fetch(`${gate.url}/v1/responses`, { method: 'POST', body: '{}' });
      const second = await fetch(`${gate.url}/v1/responses`, { method: 'POST', body: '{}' });
      expect(first.status).toBe(502);
      expect(second.status).toBe(502);
    } finally {
      await gate.close();
    }
  });

  it('answers instantly with a streamed response parsed by the product answer engine', async () => {
    const { startAiGate } = await import('../acceptance/ai-gate.mjs');
    const gate = await startAiGate({ forwardBaseUrl: 'http://127.0.0.1:1' });
    gate.answerInstantly(true);

    try {
      const engine = openAIResponsesAnswerEngine({
        baseUrl: gate.url,
        apiKey: 'local-test-key',
        model: 'test-model',
      });
      await expect(collect(engine.stream(request))).resolves.toEqual([
        { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: [] } },
        { kind: 'answer-delta', text: 'I can answer that immediately.' },
        { kind: 'completed', usage: { inputTokens: 1, outputTokens: 1 } },
      ]);
    } finally {
      await gate.close();
    }
  });
});
