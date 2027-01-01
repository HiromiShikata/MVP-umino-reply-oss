import { createServer } from 'node:http';
import { Readable } from 'node:stream';

const instantResponse = JSON.stringify({
  answered: true,
  handoff: false,
  knowledge_ids: [],
  answer: 'I can answer that immediately.',
});

const streamResponse = (response) => {
  response.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
  response.write(`data: ${JSON.stringify({ type: 'response.output_text.delta', delta: instantResponse })}\n\n`);
  response.end(
    `data: ${JSON.stringify({
      type: 'response.completed',
      response: { usage: { input_tokens: 1, output_tokens: 1 } },
    })}\n\n`,
  );
};

const jsonResponse = (response) => {
  response.writeHead(200, { 'content-type': 'application/json' });
  response.end(
    JSON.stringify({
      id: 'response-acceptance',
      object: 'response',
      output: [{ type: 'message', content: [{ type: 'output_text', text: instantResponse }] }],
      usage: { input_tokens: 1, output_tokens: 1 },
    }),
  );
};

export const startAiGate = async ({ forwardBaseUrl }) => {
  let answerInstantly = false;
  const server = createServer(async (request, response) => {
    if (answerInstantly && request.method === 'POST' && request.url?.split('?')[0] === '/v1/responses') {
      const chunks = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (body.stream === true) streamResponse(response);
        else jsonResponse(response);
      });
      return;
    }
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', async () => {
      try {
        const upstream = await fetch(`${forwardBaseUrl.replace(/\/$/, '')}${request.url ?? '/'}`, {
          method: request.method,
          headers: Object.fromEntries(Object.entries(request.headers).filter(([, value]) => value !== undefined)),
          body: ['GET', 'HEAD'].includes(request.method ?? '') ? undefined : Buffer.concat(chunks),
        });
        response.writeHead(upstream.status, Object.fromEntries(upstream.headers));
        if (upstream.body === null) response.end();
        else Readable.fromWeb(upstream.body).pipe(response);
      } catch {
        response.writeHead(502, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: { message: 'AI target unavailable' } }));
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('AI gate did not expose a port');
  return {
    url: `http://127.0.0.1:${address.port}`,
    answerInstantly: (enabled) => {
      answerInstantly = enabled;
    },
    close: async () => {
      if (!server.listening) return;
      await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    },
  };
};
