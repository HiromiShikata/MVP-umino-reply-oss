import { type ChildProcessByStdio, spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import type { Readable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

type RealtimeEvent = Record<string, unknown> & { type: string };

const children: ChildProcessByStdio<null, Readable, Readable>[] = [];
const messageQueues = new WeakMap<WebSocket, RealtimeEvent[]>();
const messageWaiters = new WeakMap<WebSocket, ((event: RealtimeEvent) => void)[]>();

const startServer = async () => {
  const child = spawn(process.execPath, [resolve('scripts/phone-simulator/fake-realtime-server.mjs')], {
    env: { ...process.env, FAKE_REALTIME_PORT: '0', FAKE_REALTIME_KEY: 'k' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  let output = '';
  const port = await new Promise<number>((resolvePort, reject) => {
    const timer = setTimeout(() => reject(new Error(`server did not start: ${output}`)), 5_000);
    child.stdout.on('data', (chunk) => {
      output += String(chunk);
      const match = /fake realtime server on http:\/\/127\.0\.0\.1:(\d+)/.exec(output);
      if (match !== null) {
        clearTimeout(timer);
        resolvePort(Number(match[1]));
      }
    });
    child.once('error', reject);
  });
  const socket = new WebSocket(`ws://127.0.0.1:${port}/v1/realtime?model=m`, {
    headers: { Authorization: 'Bearer k' },
  });
  messageQueues.set(socket, []);
  messageWaiters.set(socket, []);
  socket.on('message', (raw) => {
    const event = JSON.parse(String(raw)) as RealtimeEvent;
    const waiter = messageWaiters.get(socket)?.shift();
    if (waiter !== undefined) waiter(event);
    else messageQueues.get(socket)?.push(event);
  });
  await once(socket, 'open');
  return socket;
};

const receive = (socket: WebSocket): Promise<RealtimeEvent> => {
  const queue = messageQueues.get(socket);
  const event = queue?.shift();
  if (event !== undefined) return Promise.resolve(event);
  return new Promise((resolveEvent) => messageWaiters.get(socket)?.push(resolveEvent));
};

const receiveUntil = async (socket: WebSocket, type: string): Promise<RealtimeEvent> => {
  for (;;) {
    const event = await receive(socket);
    if (event.type === type) return event;
  }
};

const send = (socket: WebSocket, event: Record<string, unknown>) => socket.send(JSON.stringify(event));
const utterance = (text: string) => Buffer.from(`UTT:${text}`).toString('base64');
const audio = (text: string) => Buffer.from(`AUD:${text}`).toString('base64');

const closeSocket = async (socket: WebSocket) => {
  socket.close();
  if (socket.readyState !== WebSocket.CLOSED) await once(socket, 'close');
};

afterEach(async () => {
  for (const child of children.splice(0)) {
    if (child.exitCode === null) child.kill();
    await once(child, 'exit').catch(() => undefined);
  }
});

describe('fake realtime server', () => {
  it.each([
    { name: 'legacy audio formats', session: { type: 'realtime', input_audio_format: { type: 'audio/pcmu' } } },
    { name: 'missing session type', session: { audio: { input: { format: { type: 'audio/pcmu' } } } } },
  ])('rejects $name in session.update', async ({ session }) => {
    const socket = await startServer();
    send(socket, { type: 'session.update', session });
    expect(await receiveUntil(socket, 'error')).toMatchObject({ type: 'error' });
    await closeSocket(socket);
  });

  it('emits the speech lifecycle and transcription only when it is configured', async () => {
    const configured = await startServer();
    send(configured, {
      type: 'session.update',
      session: {
        type: 'realtime',
        audio: { input: { transcription: { model: 'gpt-transcribe', languages: ['ja'] } } },
      },
    });
    await receiveUntil(configured, 'session.updated');
    send(configured, { type: 'input_audio_buffer.append', audio: utterance('こんにちは') });
    const configuredEvents = [
      await receive(configured),
      await receive(configured),
      await receive(configured),
      await receive(configured),
    ];
    expect(configuredEvents.map((event) => event.type)).toEqual([
      'input_audio_buffer.speech_started',
      'input_audio_buffer.speech_stopped',
      'input_audio_buffer.committed',
      'conversation.item.input_audio_transcription.completed',
    ]);
    expect(configuredEvents.at(-1)).toMatchObject({ transcript: 'こんにちは' });
    await closeSocket(configured);

    const unconfigured = await startServer();
    send(unconfigured, {
      type: 'session.update',
      session: {
        type: 'realtime',
        audio: { input: { turn_detection: { type: 'server_vad', create_response: false } } },
      },
    });
    await receiveUntil(unconfigured, 'session.updated');
    send(unconfigured, { type: 'input_audio_buffer.append', audio: utterance('文字起こしなし') });
    const unconfiguredEvents = [await receive(unconfigured), await receive(unconfigured), await receive(unconfigured)];
    expect(unconfiguredEvents.map((event) => event.type)).toEqual([
      'input_audio_buffer.speech_started',
      'input_audio_buffer.speech_stopped',
      'input_audio_buffer.committed',
    ]);
    await expect(
      Promise.race([receive(unconfigured), new Promise((resolveEvent) => setTimeout(() => resolveEvent(null), 50))]),
    ).resolves.toBeNull();
    await closeSocket(unconfigured);
  });

  it.each([
    { name: 'default turn detection', turnDetection: undefined, startsResponse: true },
    {
      name: 'create_response false',
      turnDetection: { type: 'server_vad', create_response: false },
      startsResponse: false,
    },
  ])('$name controls automatic response creation', async ({ turnDetection, startsResponse }) => {
    const socket = await startServer();
    send(socket, {
      type: 'session.update',
      session: {
        type: 'realtime',
        audio: { input: { transcription: { model: 'gpt-transcribe' }, turn_detection: turnDetection } },
      },
    });
    await receiveUntil(socket, 'session.updated');
    send(socket, { type: 'input_audio_buffer.append', audio: utterance('質問') });
    const seen: RealtimeEvent[] = [];
    for (let index = 0; index < 5; index += 1)
      seen.push(
        await Promise.race([
          receive(socket),
          new Promise<RealtimeEvent>((resolveEvent) => setTimeout(() => resolveEvent({ type: 'timeout' }), 100)),
        ]),
      );
    expect(seen.some((event) => event.type === 'response.created')).toBe(startsResponse);
    await closeSocket(socket);
  });

  it('rejects a second response while the first response is active and keeps it active for at least 100ms', async () => {
    const socket = await startServer();
    send(socket, { type: 'session.update', session: { type: 'realtime' } });
    await receiveUntil(socket, 'session.updated');
    const startedAt = Date.now();
    send(socket, { type: 'response.create', response: { tool_choice: 'none', instructions: '読む' } });
    expect(await receiveUntil(socket, 'response.created')).toBeTruthy();
    send(socket, { type: 'response.create', response: { tool_choice: 'none', instructions: '二つ目' } });
    expect(await receiveUntil(socket, 'error')).toMatchObject({
      error: { code: 'conversation_already_has_active_response' },
    });
    await receiveUntil(socket, 'response.done');
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(100);
    await closeSocket(socket);
  });

  it('calls answer_grounding without audio and speaks fixed instructions and grounded documents', async () => {
    const socket = await startServer();
    send(socket, {
      type: 'session.update',
      session: {
        type: 'realtime',
        instructions:
          '[id=doc-1] 営業時間\n平日は9時から17時までです。\n[id=doc-2] 準委任・SES契約\nSES契約を受けられます。',
        audio: { input: { turn_detection: { type: 'server_vad', create_response: false } } },
      },
    });
    await receiveUntil(socket, 'session.updated');
    send(socket, { type: 'input_audio_buffer.append', audio: utterance('営業時間を教えてください') });
    expect((await receive(socket)).type).toBe('input_audio_buffer.speech_started');
    expect((await receive(socket)).type).toBe('input_audio_buffer.speech_stopped');
    expect((await receive(socket)).type).toBe('input_audio_buffer.committed');
    send(socket, {
      type: 'response.create',
      response: { tool_choice: { type: 'function', name: 'answer_grounding' } },
    });
    expect(await receiveUntil(socket, 'response.function_call_arguments.done')).toMatchObject({
      name: 'answer_grounding',
      call_id: expect.any(String),
    });
    expect((await receiveUntil(socket, 'response.done')).type).toBe('response.done');
    send(socket, { type: 'response.create', response: { tool_choice: 'none', instructions: '指示\n固定文' } });
    expect(await receiveUntil(socket, 'response.output_audio.delta')).toMatchObject({ delta: audio('固定文') });
    expect(await receiveUntil(socket, 'response.output_audio_transcript.done')).toMatchObject({ transcript: '固定文' });
    send(socket, {
      type: 'conversation.item.create',
      item: { type: 'function_call_output', call_id: 'call-1', output: JSON.stringify({ accepted: true }) },
    });
    send(socket, { type: 'response.create', response: { tool_choice: 'none' } });
    expect(await receiveUntil(socket, 'response.output_audio_transcript.done')).toMatchObject({
      transcript: '平日は9時から17時までです。',
    });
    expect((await receiveUntil(socket, 'response.done')).type).toBe('response.done');
    send(socket, { type: 'input_audio_buffer.append', audio: utterance('SESは受けられますか') });
    expect((await receive(socket)).type).toBe('input_audio_buffer.speech_started');
    expect((await receive(socket)).type).toBe('input_audio_buffer.speech_stopped');
    expect((await receive(socket)).type).toBe('input_audio_buffer.committed');
    send(socket, {
      type: 'response.create',
      response: { tool_choice: { type: 'function', name: 'answer_grounding' } },
    });
    expect(await receiveUntil(socket, 'response.function_call_arguments.done')).toMatchObject({
      arguments: JSON.stringify({ isQuestion: true, knowledgeDocumentId: 'doc-2' }),
    });
    await closeSocket(socket);
  });
});
