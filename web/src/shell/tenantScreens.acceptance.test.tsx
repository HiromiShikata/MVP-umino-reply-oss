import { cleanup, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuditLogsPage } from '../audit-logs';

const response = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
const session = (tenantId: string | null) => ({
  user: {
    id: 'user',
    email: 'user@example.test',
    displayName: '利用者',
    tenantId,
    roleKind: tenantId ? 'owner' : 'superAdmin',
    permissions: [],
  },
});

describe('tenant screen access', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('requests the audit log list once for an Owner', async () => {
    const fetch = vi.fn((input: RequestInfo | URL) =>
      String(input).includes('/api/v1/session')
        ? response(session('tenant-1'))
        : response({ auditLogs: [], limit: 50, offset: 0 }),
    );
    vi.stubGlobal('fetch', fetch);
    render(<AuditLogsPage />, { wrapper: ({ children }) => <MemoryRouter>{children}</MemoryRouter> });
    await waitFor(() =>
      expect(fetch.mock.calls.filter(([input]) => String(input).includes('audit-logs'))).toHaveLength(1),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetch.mock.calls.filter(([input]) => String(input).includes('audit-logs'))).toHaveLength(1);
  });
});
