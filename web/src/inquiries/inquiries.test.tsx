import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InquirySummary } from '../../../src/contract/v1/dto';
import { InquiryListPage } from './index';

interface RecordedRequest {
  readonly method: string;
  readonly url: URL;
}

type ListQueryKey = 'status' | 'q' | 'channel' | 'offset';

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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function buildInquiry(index: number): InquirySummary {
  return {
    id: `inquiry-${index}`,
    channel: 'web',
    status: 'todo',
    createdAt: '2026-12-28T11:58:00.000Z',
    organizationId: null,
    organizationName: null,
    assignee: null,
    question: `テスト用の質問 ${index}`,
    handoffReason: null,
  };
}

function installFakeInquiryPort(inquiries: readonly InquirySummary[]): { readonly requests: RecordedRequest[] } {
  const requests: RecordedRequest[] = [];
  const fetchFake = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href, 'http://localhost');
    const method = init?.method ?? 'GET';
    requests.push({ method, url });
    if (url.pathname === '/api/v1/session') {
      return jsonResponse({ user: sessionUser });
    }
    if (method === 'GET' && /^\/api\/v1\/tenants\/[^/]+\/inquiries$/.test(url.pathname)) {
      const limit = Number(url.searchParams.get('limit') ?? '20');
      const offset = Number(url.searchParams.get('offset') ?? '0');
      return jsonResponse({
        inquiries: inquiries.slice(offset, offset + limit),
        total: inquiries.length,
        limit,
        offset,
      });
    }
    return jsonResponse({ error: 'not served by the fake' }, 404);
  });
  vi.stubGlobal('fetch', fetchFake);
  return { requests };
}

function renderListPage(path: string): void {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/inquiries" element={<InquiryListPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function listRequests(requests: readonly RecordedRequest[]): readonly RecordedRequest[] {
  return requests.filter((request) => request.method === 'GET' && request.url.pathname.endsWith('/inquiries'));
}

function expectListQuery(
  requests: readonly RecordedRequest[],
  expected: Readonly<Partial<Record<ListQueryKey, string | null>>>,
  label: string,
): void {
  const lists = listRequests(requests);
  const last = lists[lists.length - 1];
  if (last === undefined) {
    throw new Error(`${label}: no inquiry list request was sent`);
  }
  for (const key of Object.keys(expected) as ListQueryKey[]) {
    const raw = last.url.searchParams.get(key);
    const actual = raw === null || raw === '' ? (key === 'offset' ? '0' : null) : raw;
    expect(actual, `${label}: list query ${key}`).toBe(expected[key]);
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('inquiry list query', () => {
  it.each([
    { label: '要対応', startPath: '/inquiries', tab: '要対応', expectedStatus: 'todo' },
    { label: '引き継ぎ中', startPath: '/inquiries', tab: '引き継ぎ中', expectedStatus: 'handoff' },
    { label: '対応済み', startPath: '/inquiries', tab: '対応済み', expectedStatus: 'done' },
    { label: '回答済み', startPath: '/inquiries', tab: '回答済み', expectedStatus: 'answered' },
    {
      label: 'すべて from a filtered list',
      startPath: '/inquiries?status=todo',
      tab: 'すべて',
      expectedStatus: null,
    },
  ])('builds the list query from the selected tab: $label', async (testCase) => {
    const network = installFakeInquiryPort([buildInquiry(1)]);
    const view = render(
      <MemoryRouter initialEntries={[testCase.startPath]}>
        <Routes>
          <Route path="/inquiries" element={<InquiryListPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(listRequests(network.requests).length).toBeGreaterThan(0));
    await screen.findByText('テスト用の質問 1');
    fireEvent.click(screen.getByRole('link', { name: new RegExp(`^${testCase.tab}`) }));
    await waitFor(() => expect(listRequests(network.requests).length).toBeGreaterThan(1));
    await screen.findByText('テスト用の質問 1');
    expectListQuery(network.requests, { status: testCase.expectedStatus }, testCase.label);
    view.unmount();
    vi.unstubAllGlobals();
  });

  it.each([
    { input: '見積もり', expectedQ: '見積もり' },
    { input: '', expectedQ: null },
  ])('builds the list query from the search text: $input', async (testCase) => {
    const network = installFakeInquiryPort([buildInquiry(1)]);
    const view = render(
      <MemoryRouter initialEntries={['/inquiries']}>
        <Routes>
          <Route path="/inquiries" element={<InquiryListPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(listRequests(network.requests).length).toBeGreaterThan(0));
    await screen.findByText('テスト用の質問 1');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: testCase.input } });
    if (testCase.input !== '') {
      await waitFor(() => expect(listRequests(network.requests).length).toBeGreaterThan(1));
    }
    await screen.findByText('テスト用の質問 1');
    expectListQuery(network.requests, { q: testCase.expectedQ }, `search "${testCase.input}"`);
    view.unmount();
    vi.unstubAllGlobals();
  });

  it('builds the list query from the channel', async () => {
    const cases: readonly { readonly value: string; readonly expectedChannel: string | null }[] = [
      { value: 'web', expectedChannel: 'web' },
      { value: 'phone', expectedChannel: 'phone' },
      { value: '', expectedChannel: null },
    ];
    for (const testCase of cases) {
      const network = installFakeInquiryPort([]);
      const view = render(
        <MemoryRouter initialEntries={['/inquiries?channel=web']}>
          <Routes>
            <Route path="/inquiries" element={<InquiryListPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await waitFor(() => expect(listRequests(network.requests).length).toBeGreaterThan(0));
      fireEvent.change(screen.getByLabelText('受け方'), { target: { value: testCase.value } });
      await waitFor(() =>
        expectListQuery(network.requests, { channel: testCase.expectedChannel }, `channel "${testCase.value}"`),
      );
      view.unmount();
      vi.unstubAllGlobals();
    }
  });

  it('keeps the other filters when one filter changes', async () => {
    const network = installFakeInquiryPort([]);
    renderListPage('/inquiries?status=todo&q=見積もり&channel=web');
    await waitFor(() => expect(listRequests(network.requests).length).toBeGreaterThan(0));

    fireEvent.click(screen.getByRole('link', { name: /^回答済み/ }));
    await waitFor(() =>
      expectListQuery(network.requests, { status: 'answered', q: '見積もり', channel: 'web' }, 'tab changed'),
    );

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '料金' } });
    await waitFor(() =>
      expectListQuery(network.requests, { status: 'answered', q: '料金', channel: 'web' }, 'search changed'),
    );

    fireEvent.change(screen.getByLabelText('受け方'), { target: { value: 'phone' } });
    await waitFor(() =>
      expectListQuery(network.requests, { status: 'answered', q: '料金', channel: 'phone' }, 'channel changed'),
    );
  });

  it('changes the page of the same query', async () => {
    const inquiries = Array.from({ length: 45 }, (_unused, index) => buildInquiry(index + 1));
    const cases: readonly {
      readonly label: string;
      readonly startPath: string;
      readonly control: string;
      readonly expectedOffset: string;
    }[] = [
      {
        label: 'next page',
        startPath: '/inquiries?status=todo&q=見積もり&channel=web',
        control: '次',
        expectedOffset: '20',
      },
      {
        label: 'previous page',
        startPath: '/inquiries?status=todo&q=見積もり&channel=web&offset=20',
        control: '前',
        expectedOffset: '0',
      },
    ];
    for (const testCase of cases) {
      const network = installFakeInquiryPort(inquiries);
      const view = render(
        <MemoryRouter initialEntries={[testCase.startPath]}>
          <Routes>
            <Route path="/inquiries" element={<InquiryListPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await waitFor(() => expect(listRequests(network.requests).length).toBeGreaterThan(0));
      fireEvent.click(screen.getByRole('button', { name: new RegExp(testCase.control) }));
      await waitFor(() =>
        expectListQuery(
          network.requests,
          { status: 'todo', q: '見積もり', channel: 'web', offset: testCase.expectedOffset },
          testCase.label,
        ),
      );
      view.unmount();
      vi.unstubAllGlobals();
    }
  });

  it('shows the empty state and no sample record when no inquiry exists', async () => {
    const paths: readonly string[] = ['/inquiries', '/inquiries?status=todo', '/inquiries?q=該当なし'];
    for (const path of paths) {
      const network = installFakeInquiryPort([]);
      const view = render(
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/inquiries" element={<InquiryListPage />} />
          </Routes>
        </MemoryRouter>,
      );
      await waitFor(() => expect(listRequests(network.requests).length).toBeGreaterThan(0));
      expect(await screen.findByRole('heading', { name: '問い合わせ' }), path).toBeTruthy();
      expect(screen.queryAllByRole('listitem'), path).toHaveLength(0);
      expect(screen.queryByText('見積もりを無料で作ってもらえますか。'), path).toBeNull();
      view.unmount();
      vi.unstubAllGlobals();
    }
  });
});
