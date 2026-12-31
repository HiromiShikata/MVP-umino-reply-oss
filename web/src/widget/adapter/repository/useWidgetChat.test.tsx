import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { VisitorWidgetDto } from '../../../../../src/contract/v1/dto';
import { useWidgetChat } from './useWidgetChat';

const widget: VisitorWidgetDto = {
  siteCode: 'sample-site',
  botName: 'Stellar Dune Reply',
  companyName: '株式会社星砂ラボ',
  firstGreeting: 'ご質問をどうぞ。',
  acceptingState: 'accepting',
};

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const streamResponse = (events: readonly string[], status = 200) => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(events.join('')));
      controller.close();
    },
  });
  return new Response(body, { status, headers: { 'content-type': 'text/event-stream' } });
};

const stream = (inquiryId: string, visitorToken: string, answer: string) =>
  [
    `event: inquiry\ndata: ${JSON.stringify({ inquiryId, visitorToken })}\n\n`,
    `event: answer-delta\ndata: ${JSON.stringify({ text: answer })}\n\n`,
    `event: answer-finished\ndata: ${JSON.stringify({ message: { id: 'answer-1', sender: 'ai', body: answer, citedKnowledgeTitles: ['根拠'] }, handedOff: false })}\n\n`,
  ] as const;

describe('useWidgetChat', () => {
  it.each([
    { name: 'loaded', result: response(widget), expected: { kind: 'loaded', widget } },
    { name: 'not found', result: response({}, 404), expected: { kind: 'not-found' } },
    {
      name: 'failed',
      result: response({}, 500),
      expected: { kind: 'failed', message: '通信に失敗しました。もう一度お試しください。' },
    },
  ])('loads the widget as $name', async ({ result, expected }) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(result));
    const { result: hook } = renderHook(() => useWidgetChat('sample-site', 'https://site.example.test'));
    await waitFor(() => expect(hook.current.load).toEqual(expected));
  });

  it('asks a first question and then uses the messages path', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(response(widget))
      .mockResolvedValueOnce(streamResponse(stream('inquiry-1', 'token-1', '回答です。')))
      .mockResolvedValueOnce(streamResponse(stream('inquiry-1', 'token-1', '続きです。')));
    vi.stubGlobal('fetch', fetch);
    const { result: hook } = renderHook(() => useWidgetChat('sample-site', 'https://site.example.test'));
    await waitFor(() => expect(hook.current.load.kind).toBe('loaded'));
    await act(async () => hook.current.ask(' 最初の質問 '));
    await waitFor(() => expect(hook.current.messages.at(-1)?.body).toBe('回答です。'));
    await act(async () => hook.current.ask('続きの質問'));
    await waitFor(() => expect(hook.current.messages.at(-1)?.body).toBe('続きです。'));
    expect(fetch.mock.calls[1]?.[0]).toBe('/api/v1/visitor/widgets/sample-site/inquiries');
    expect(fetch.mock.calls[2]?.[0]).toBe('/api/v1/visitor/inquiries/inquiry-1/messages');
  });

  it('handles stream error events and rejected streams', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(response(widget))
      .mockResolvedValueOnce(streamResponse(['event: error\ndata: {}\n\n']))
      .mockRejectedValueOnce(new Error('接続失敗'));
    vi.stubGlobal('fetch', fetch);
    const { result: hook } = renderHook(() => useWidgetChat('sample-site', 'https://site.example.test'));
    await waitFor(() => expect(hook.current.load.kind).toBe('loaded'));
    await act(async () => hook.current.ask('未回答の質問'));
    expect(hook.current.handedOff).toBe(true);
    await act(async () => hook.current.ask('通信を試す質問'));
    expect(hook.current.errorMessage).toBe('接続失敗');
  });

  it('ignores a blank question and submits contact success or failure', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(response(widget))
      .mockResolvedValueOnce(streamResponse(stream('inquiry-1', 'token-1', '回答です。')))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(response({ error: { message: '連絡先を受け付けられません。' } }, 400));
    vi.stubGlobal('fetch', fetch);
    const { result: hook } = renderHook(() => useWidgetChat('sample-site', 'https://site.example.test'));
    await waitFor(() => expect(hook.current.load.kind).toBe('loaded'));
    await act(async () => hook.current.ask('   '));
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => hook.current.ask('質問'));
    await waitFor(() => expect(hook.current.messages.at(-1)?.body).toBe('回答です。'));
    await act(async () => hook.current.requestHandoff({ name: '訪問者', contact: 'visitor@example.test' }));
    expect(hook.current.handoffState).toBe('sent');
    await act(async () => hook.current.requestHandoff({ name: '訪問者', contact: 'visitor@example.test' }));
    expect(hook.current.handoffState).toBe('failed');
    expect(hook.current.errorMessage).toBe('連絡先を受け付けられません。');
  });
});
