import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminTenantDetailPage } from './index';

afterEach(() => vi.restoreAllMocks());
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const detail = {
  tenant: { id: 'tenant', name: 'テナント', status: 'active' },
  phoneNumbers: [{ id: 'line-1', phoneNumber: '+15550100001' }],
  usage: { users: 3, organizations: 2, inquiries: 4, calls: 5, answerDocuments: 6 },
  aiUsage: { monthYen: 700, capYen: 1000 },
  expiredOwnerInvitation: { email: 'expired.owner@example.test', expiresAt: '2026-12-28T00:00:00.000Z' },
};

describe('admin tenant detail', () => {
  it('registers and removes a phone number from the tenant detail screen', async () => {
    const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST')
        return Promise.resolve(json({ phoneNumber: { id: 'line-2', phoneNumber: '+15550100002' } }));
      if (init?.method === 'DELETE') return Promise.resolve(json({ phoneNumber: null }));
      return Promise.resolve(json(detail));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter initialEntries={['/admin/tenants/tenant']}>
        <Routes>
          <Route path="/admin/tenants/:tenantId" element={<AdminTenantDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('heading', { name: '電話番号' })).toBeTruthy());
    expect(screen.getByText('+15550100001')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('電話番号'), { target: { value: '+15550100002' } });
    fireEvent.click(screen.getByRole('button', { name: '番号を登録' }));
    await waitFor(() => expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'POST')).toBe(true));
    const [removeFirst] = await screen.findAllByRole('button', { name: '外す' });
    fireEvent.click(removeFirst as HTMLElement);
    await waitFor(() => expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'DELETE')).toBe(true));
  });

  it('pins tenant, usage and AI usage rendering and the suspend/resume action', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation((_input: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'PUT'
          ? Promise.resolve(json({ tenant: { ...detail.tenant, status: 'suspended' } }))
          : Promise.resolve(json({ ...detail, expiredOwnerInvitation: null })),
      );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter initialEntries={['/admin/tenants/tenant']}>
        <Routes>
          <Route path="/admin/tenants/:tenantId" element={<AdminTenantDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('テナント')).toBeTruthy());
    expect(screen.getByText('利用量')).toBeTruthy();
    expect(screen.getByText('¥700')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Owner の招待' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'テナントを停止' }));
    fireEvent.click(screen.getByRole('button', { name: '実行' }));
    await waitFor(() => expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'PUT')).toBe(true));
    await waitFor(() => expect(screen.getByText('停止中')).toBeTruthy());
  });

  it('shows an expired owner invitation and removes it after resending', async () => {
    const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === 'PUT'
        ? Promise.resolve(
            json({
              invitation: { email: detail.expiredOwnerInvitation.email, expiresAt: '2026-12-31T00:00:00.000Z' },
            }),
          )
        : Promise.resolve(json(detail)),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter initialEntries={['/admin/tenants/tenant']}>
        <Routes>
          <Route path="/admin/tenants/:tenantId" element={<AdminTenantDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Owner の招待' })).toBeTruthy());
    expect(screen.getByText('expired.owner@example.test')).toBeTruthy();
    expect(screen.getByText('期限切れ')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '招待を送り直す' }));
    await waitFor(() => expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'PUT')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Owner の招待' })).toBeNull());
  });

  it('keeps the expired invitation and shows the server message when resend fails', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation((_input: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'PUT'
          ? Promise.resolve(json({ error: { message: '招待メールを送れませんでした。' } }, 500))
          : Promise.resolve(json(detail)),
      );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter initialEntries={['/admin/tenants/tenant']}>
        <Routes>
          <Route path="/admin/tenants/:tenantId" element={<AdminTenantDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: '招待を送り直す' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: '招待を送り直す' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('招待メールを送れませんでした。'));
    expect(screen.getByRole('button', { name: '招待を送り直す' })).toBeTruthy();
  });

  it('clears the failure message and removes the owner invitation after retrying resend', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => Promise.resolve(json(detail)))
      .mockImplementationOnce(() =>
        Promise.resolve(json({ error: { message: '招待メールを送れませんでした。' } }, 500)),
      )
      .mockImplementationOnce(() =>
        Promise.resolve(
          json({
            invitation: { email: detail.expiredOwnerInvitation.email, expiresAt: '2026-12-31T00:00:00.000Z' },
          }),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter initialEntries={['/admin/tenants/tenant']}>
        <Routes>
          <Route path="/admin/tenants/:tenantId" element={<AdminTenantDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: '招待を送り直す' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: '招待を送り直す' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('招待メールを送れませんでした。'));

    fireEvent.click(screen.getByRole('button', { name: '招待を送り直す' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Owner の招待' })).toBeNull());
  });

  it('shows phone registration and removal failures without changing the list', async () => {
    const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST' || init?.method === 'DELETE') {
        return Promise.resolve(json({ error: { message: '電話番号を変更できませんでした。' } }, 500));
      }
      return Promise.resolve(json(detail));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter initialEntries={['/admin/tenants/tenant']}>
        <Routes>
          <Route path="/admin/tenants/:tenantId" element={<AdminTenantDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('+15550100001')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('電話番号'), { target: { value: '+15550100002' } });
    fireEvent.click(screen.getByRole('button', { name: '番号を登録' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('電話番号を変更できませんでした。'));
    expect(screen.getByText('+15550100001')).toBeTruthy();
    expect(screen.queryByText('+15550100002')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '外す' }));
    await waitFor(() => expect(fetchMock.mock.calls.filter((call) => call[1]?.method === 'DELETE')).toHaveLength(1));
    expect(screen.getByText('+15550100001')).toBeTruthy();
  });
});
