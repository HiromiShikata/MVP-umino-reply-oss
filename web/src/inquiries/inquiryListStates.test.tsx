import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InquiryListResponse } from '../../../src/contract/v1/dto';
import { InquiryListPage } from './index';

const sessionUser = {
  id: 'user-1',
  email: 'user@example.test',
  displayName: '担当者',
  roleKind: 'custom',
  roleName: '担当者',
  tenantId: 'tenant-1',
  tenantName: 'テナント',
  permissions: ['InquiryHandling'],
};

const listResponse: InquiryListResponse = {
  inquiries: [],
  total: 0,
  limit: 20,
  offset: 0,
  statusCounts: { todo: 0, handoff: 0, done: 0, answered: 0 },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderInquiryList(): void {
  render(
    <MemoryRouter initialEntries={['/inquiries']}>
      <Routes>
        <Route path="/inquiries" element={<InquiryListPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function installFetch(listAnswer: Response | Promise<Response> | (() => Promise<Response>)) {
  let listRequests = 0;
  const fetchFake = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (new URL(href, 'http://localhost').pathname === '/api/v1/session') {
      return jsonResponse({ user: sessionUser });
    }
    listRequests += 1;
    if (typeof listAnswer === 'function') {
      return listAnswer();
    }
    return listAnswer;
  });
  vi.stubGlobal('fetch', fetchFake);
  return {
    fetchFake,
    get listRequests() {
      return listRequests;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('inquiry list states', () => {
  it('shows the designed forbidden state for a 403 answer', async () => {
    installFetch(jsonResponse({ error: { code: 'forbidden', message: '権限エラー' } }, 403));
    renderInquiryList();

    expect(await screen.findByRole('alert')).toHaveTextContent('権限がありません');
    expect(screen.getByRole('button', { name: '戻る' })).toBeTruthy();
  });

  it('shows communication failure and reloads the list when requested', async () => {
    let firstRequest = true;
    const network = installFetch(() => {
      if (firstRequest) {
        firstRequest = false;
        return Promise.reject(new Error('network down'));
      }
      return Promise.resolve(jsonResponse(listResponse));
    });
    renderInquiryList();

    expect(await screen.findByRole('alert')).toHaveTextContent('通信に失敗しました。もう一度お試しください。');
    screen.getByRole('button', { name: '再読み込み' }).click();
    await waitFor(() => expect(network.listRequests).toBe(2));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('shows the designed not-found state for a 404 answer', async () => {
    installFetch(jsonResponse({ error: { code: 'not_found', message: '見つかりません' } }, 404));
    renderInquiryList();

    expect(await screen.findByRole('alert')).toHaveTextContent('ページが見つかりません');
    expect(screen.getByRole('link', { name: '問い合わせへ' })).toHaveAttribute('href', '/inquiries');
  });

  it('shows loading while the inquiry list is pending', async () => {
    let resolveList!: (response: Response) => void;
    const pendingList = new Promise<Response>((resolve) => {
      resolveList = resolve;
    });
    installFetch(pendingList);
    renderInquiryList();

    expect(await screen.findByRole('status')).toHaveTextContent('読み込み中');
    resolveList(jsonResponse(listResponse));
  });
});
