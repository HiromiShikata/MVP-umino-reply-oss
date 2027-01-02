import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CallSummary, CallTranscriptResponse } from '../../../../../src/contract/v1/dto';
import { useCallDetail } from './useCallDetail';

const call = (inquiryId: string): CallSummary => ({
  inquiryId,
  startedAt: '2026-12-28T01:20:00Z',
  endedAt: '2026-12-28T01:21:10Z',
  durationSeconds: 70,
  recordingConsent: true,
  transcriptConsent: true,
  title: inquiryId,
  status: 'answered',
  handoffReason: null,
  handoffContactPhone: null,
  hasRecording: false,
  reception: null,
});

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

const response = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe('useCallDetail', () => {
  it('keeps the newest call after an older call response arrives last', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<Response>>>();
    const fetchFake = vi.fn((input: RequestInfo | URL) => {
      const path = new URL(typeof input === 'string' ? input : input.toString(), 'http://localhost').pathname;
      const request = deferred<Response>();
      pending.set(path, request);
      return request.promise;
    });
    vi.stubGlobal('fetch', fetchFake);

    const hook = renderHook(({ inquiryId }) => useCallDetail('tenant-1', inquiryId), {
      initialProps: { inquiryId: 'call-a' },
    });
    hook.rerender({ inquiryId: 'call-b' });

    await act(async () => {
      pending.get('/api/v1/tenants/tenant-1/calls/call-b')?.resolve(response(call('call-b')));
      pending
        .get('/api/v1/tenants/tenant-1/calls/call-b/transcript')
        ?.resolve(response({ segments: [] } satisfies CallTranscriptResponse));
    });
    await waitFor(() => expect(hook.result.current.kind).toBe('loaded'));
    expect(hook.result.current.kind === 'loaded' ? hook.result.current.call.inquiryId : null).toBe('call-b');

    await act(async () => {
      pending.get('/api/v1/tenants/tenant-1/calls/call-a')?.resolve(response(call('call-a')));
      pending
        .get('/api/v1/tenants/tenant-1/calls/call-a/transcript')
        ?.resolve(response({ segments: [] } satisfies CallTranscriptResponse));
    });

    await waitFor(() => expect(hook.result.current.kind).toBe('loaded'));
    expect(hook.result.current.kind === 'loaded' ? hook.result.current.call.inquiryId : null).toBe('call-b');
  });
});
