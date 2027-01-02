import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CallListResponse, CallSummary } from '../../../../../src/contract/v1/dto';
import { useCalls } from './useCalls';

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

const response = (body: CallListResponse) => new Response(JSON.stringify(body), { status: 200 });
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

afterEach(() => vi.unstubAllGlobals());

describe('useCalls', () => {
  it('keeps the newest tenant list after an older tenant response arrives last', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<Response>>>();
    const fetchFake = vi.fn((input: RequestInfo | URL) => {
      const path = new URL(typeof input === 'string' ? input : input.toString(), 'http://localhost').pathname;
      const request = deferred<Response>();
      pending.set(path, request);
      return request.promise;
    });
    vi.stubGlobal('fetch', fetchFake);

    const hook = renderHook(({ tenantId }) => useCalls(tenantId), { initialProps: { tenantId: 'tenant-a' } });
    hook.rerender({ tenantId: 'tenant-b' });

    await act(async () => {
      pending.get('/api/v1/tenants/tenant-b/calls')?.resolve(response({ calls: [call('call-b')] }));
    });
    await waitFor(() => expect(hook.result.current.kind).toBe('loaded'));
    expect(hook.result.current.kind === 'loaded' ? hook.result.current.calls[0]?.inquiryId : null).toBe('call-b');

    await act(async () => {
      pending.get('/api/v1/tenants/tenant-a/calls')?.resolve(response({ calls: [call('call-a')] }));
    });

    await waitFor(() => expect(hook.result.current.kind).toBe('loaded'));
    expect(hook.result.current.kind === 'loaded' ? hook.result.current.calls[0]?.inquiryId : null).toBe('call-b');
  });
});
