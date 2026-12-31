import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentSessionState } from '../shell/adapter/repository/useCurrentSession';
import { AuditLogsPage } from './index';

const session = vi.hoisted(() => ({
  current: { kind: 'signedIn', user: { tenantId: 'tenant-1' } } as CurrentSessionState,
}));

vi.mock('../shell/adapter/repository/useCurrentSession', () => ({
  useCurrentSession: () => session.current,
}));

const errorResponse = () =>
  new Response(JSON.stringify({ error: { code: 'temporary_failure', message: '読み込みに失敗しました' } }), {
    status: 500,
  });

const successResponse = () =>
  new Response(
    JSON.stringify({
      auditLogs: [
        {
          id: 'log-1',
          occurredAt: '2026-12-28T00:00:00.000Z',
          actorUserId: 'user-1',
          actorName: '担当者',
          action: 'user.update',
          targetType: 'user',
          targetId: 'user-2',
          targetName: '更新された利用者',
          result: 'success',
        },
      ],
      limit: 50,
      offset: 0,
    }),
    { status: 200 },
  );

afterEach(() => vi.unstubAllGlobals());

describe('AuditLogsPage reload', () => {
  it('retries a failed load and shows entries when the retry succeeds', async () => {
    const fetchFake = vi.fn().mockResolvedValueOnce(errorResponse()).mockResolvedValueOnce(successResponse());
    vi.stubGlobal('fetch', fetchFake);

    render(
      <MemoryRouter initialEntries={['/audit-logs']}>
        <Routes>
          <Route path="/audit-logs" element={<AuditLogsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const reload = await screen.findByRole('button', { name: '再読み込み' });
    fireEvent.click(reload);

    await waitFor(() => expect(fetchFake).toHaveBeenCalledTimes(2));
    expect((await screen.findAllByText('更新された利用者')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: '再読み込み' })).toBeNull();
  });
});
