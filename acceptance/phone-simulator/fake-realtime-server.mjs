import { appendFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';

const port = Number(process.env.FAKE_REALTIME_PORT ?? 0);
const expectedKey = process.env.FAKE_REALTIME_KEY ?? 'local-fake-key';
const logPath = process.env.FAKE_REALTIME_LOG ?? '';
const log = (entry) => {
  if (logPath !== '') appendFileSync(logPath, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
};
const decode = (base64) => Buffer.from(base64, 'base64').toString('utf8');
const encode = (text) => Buffer.from(text, 'utf8').toString('base64');
const parseDocuments = (instructions) =>
  instructions.split('\n').flatMap((line, index, lines) => {
    const match = /^\[id=([^\]]+)\] (.*)$/.exec(line);
    return match === null ? [] : [{ id: match[1], title: match[2], body: lines[index + 1] ?? '' }];
  });
const matches = (question, document) =>
  document.title
    .split(/[・\s]/)
    .map((token) => token.replace(/契約$/, ''))
    .filter((token) => token.length >= 2)
    .some((token) => question.includes(token));
const forwardBase = process.env.FAKE_REALTIME_FORWARD_HTTP_BASE ?? '';
const server = createServer((request, response) => {
  if (forwardBase === '' || !request.url?.startsWith('/v1/responses')) return response.writeHead(404).end();
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', async () => {
    try {
      const upstream = await fetch(forwardBase.replace(/\/$/, '') + request.url, {
        method: 'POST',
        headers: {
          authorization: request.headers.authorization ?? '',
          'content-type': request.headers['content-type'] ?? 'application/json',
        },
        body: Buffer.concat(chunks),
      });
      response.writeHead(upstream.status, {
        'content-type': upstream.headers.get('content-type') ?? 'application/json',
      });
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      response.writeHead(502, { 'content-type': 'application/json' });
      response.end();
    }
  });
});
const wss = new WebSocketServer({ noServer: true });
server.on('upgrade', (request, socket, head) => {
  if (!request.url?.startsWith('/v1/realtime')) return socket.destroy();
  if (request.headers.authorization !== `Bearer ${expectedKey}`) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    return socket.destroy();
  }
  wss.handleUpgrade(request, socket, head, connect);
});
let nextConnection = 1;
const connect = (client) => {
  const connection = nextConnection;
  nextConnection += 1;
  const state = { documents: [], lastVisitorText: '', transcription: false, turnDetection: undefined, active: false };
  const emit = (event) => {
    log({ connection, direction: 'out', type: event.type });
    client.send(JSON.stringify(event));
  };
  const finish = () => {
    state.active = false;
    emit({ type: 'response.done' });
  };
  const speak = (text) => {
    log({ connection, direction: 'out', type: 'speak', text });
    emit({ type: 'response.output_audio.delta', delta: encode(`AUD:${text}`) });
    emit({ type: 'response.output_audio.done' });
    emit({ type: 'response.output_audio_transcript.done', transcript: text });
    finish();
  };
  const begin = (response) => {
    if (state.active) {
      emit({ type: 'error', error: { code: 'conversation_already_has_active_response' } });
      return;
    }
    state.active = true;
    emit({ type: 'response.created' });
    setTimeout(() => {
      if (response?.instructions !== undefined) speak(response.instructions.split('\n').at(-1) ?? '');
      else if (response?.tool_choice?.type === 'function') {
        const document = state.documents.find((candidate) => matches(state.lastVisitorText, candidate));
        emit({
          type: 'response.function_call_arguments.done',
          name: 'answer_grounding',
          call_id: 'call-1',
          arguments: JSON.stringify({
            isQuestion: !state.lastVisitorText.includes('ありがとう'),
            knowledgeDocumentId: document?.id ?? null,
          }),
        });
        finish();
      } else {
        const document = state.documents.find((candidate) => matches(state.lastVisitorText, candidate));
        speak(document?.body ?? '');
      }
    }, 100);
  };
  log({ connection, event: 'connected' });
  client.on('message', (raw) => {
    const event = JSON.parse(String(raw));
    log({ connection, direction: 'in', type: event.type });
    if (event.type === 'session.update') {
      const session = event.session ?? {};
      if (
        session.type !== 'realtime' ||
        session.input_audio_format !== undefined ||
        session.output_audio_format !== undefined
      ) {
        emit({ type: 'error', error: { code: 'invalid_session' } });
        return;
      }
      state.documents = parseDocuments(session.instructions ?? '');
      state.transcription = session.audio?.input?.transcription !== undefined;
      state.turnDetection = session.audio?.input?.turn_detection;
      emit({ type: 'session.updated' });
    } else if (event.type === 'input_audio_buffer.append') {
      const text = decode(event.audio ?? '');
      if (!text.startsWith('UTT:')) return;
      state.lastVisitorText = text.slice(4);
      emit({ type: 'input_audio_buffer.speech_started' });
      emit({ type: 'input_audio_buffer.speech_stopped' });
      emit({ type: 'input_audio_buffer.committed' });
      if (state.transcription)
        emit({ type: 'conversation.item.input_audio_transcription.completed', transcript: state.lastVisitorText });
      if (state.turnDetection?.create_response !== false) begin({});
    } else if (event.type === 'response.create') begin(event.response ?? {});
    else if (event.type === 'conversation.item.create') log({ connection, direction: 'accepted', type: event.type });
  });
};
server.listen(port, '127.0.0.1', () =>
  process.stdout.write(`fake realtime server on http://127.0.0.1:${server.address().port}\n`),
);
