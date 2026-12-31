import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InquiryAssigneeCandidate, InquiryDetailResponse, InquiryMessageDto } from '../../../src/contract/v1/dto';
import { InquiryDetailPage } from './index';

interface RecordedRequest {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}

const sessionUser = {
  id: 'user-1',
  email: 'user@example.test',
  displayName: '担当者',
  roleKind: 'custom',
  roleName: '担当者',
  tenantId: 'tenant-1',
  tenantName: 'テナント',
  permissions: ['InquiryHandling', 'CallRecordManagement'],
};

const visitorMessage: InquiryMessageDto = {
  id: 'message-1',
  sender: 'visitor',
  body: '訪問者からの質問本文',
  createdAt: '2026-12-28T11:58:00.000Z',
  citedKnowledgeDocuments: [],
};

const aiMessage: InquiryMessageDto = {
  id: 'message-2',
  sender: 'ai',
  body: 'AI が返した回答本文',
  createdAt: '2026-12-28T11:59:00.000Z',
  citedKnowledgeDocuments: [],
};

const boundaryAiMessage: InquiryMessageDto = {
  id: 'message-boundary-ai',
  sender: 'ai',
  body: '日付境界前の回答本文',
  createdAt: '2026-12-28T14:59:00.000Z',
  citedKnowledgeDocuments: [],
};

const boundaryStaffMessage: InquiryMessageDto = {
  id: 'message-boundary-staff',
  sender: 'staff',
  body: '日付境界後の担当者本文',
  createdAt: '2026-12-28T15:00:00.000Z',
  citedKnowledgeDocuments: [],
};

const candidates: readonly InquiryAssigneeCandidate[] = [
  { userId: 'user-2', displayName: '候補 A' },
  { userId: 'user-3', displayName: '候補 B' },
];

function buildDetail(messages: readonly InquiryMessageDto[]): InquiryDetailResponse {
  return {
    inquiry: {
      id: 'inquiry-1',
      channel: 'web',
      status: 'todo',
      createdAt: '2026-12-28T11:58:00.000Z',
      organizationId: null,
      organizationName: null,
      assignee: null,
      question: '見出しに出る質問文',
      handoffReason: null,
    },
    messages,
    handoff: null,
    call: null,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function installFakeInquiryPort(messages: readonly InquiryMessageDto[]): { readonly requests: RecordedRequest[] } {
  const requests: RecordedRequest[] = [];
  let currentMessages = [...messages];
  const fetchFake = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href, 'http://localhost');
    const method = init?.method ?? 'GET';
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    requests.push({ method, path: url.pathname, body });
    const segments = url.pathname.split('/').filter((segment) => segment !== '');
    if (url.pathname === '/api/v1/session') {
      return jsonResponse({ user: sessionUser });
    }
    const rest = segments.slice(5);
    if (
      segments[0] !== 'api' ||
      segments[1] !== 'v1' ||
      segments[2] !== 'tenants' ||
      segments[4] !== 'inquiries' ||
      rest[0] !== 'inquiry-1'
    ) {
      return jsonResponse({ error: 'not served by the fake' }, 404);
    }
    const [, sub, subId] = rest;
    if (rest.length === 1 && method === 'GET') {
      return jsonResponse(buildDetail(currentMessages));
    }
    if (rest.length === 1 && method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    if (sub === 'assignee-candidates' && method === 'GET') {
      return jsonResponse({ candidates });
    }
    if (sub === 'assignee' && method === 'PUT') {
      return new Response(null, { status: 204 });
    }
    if (sub === 'messages' && subId === undefined && method === 'POST') {
      const reply: InquiryMessageDto = {
        id: 'message-3',
        sender: 'staff',
        body: typeof body === 'object' && body !== null && 'body' in body ? String(body.body) : '',
        createdAt: '2026-12-28T12:00:00.000Z',
        citedKnowledgeDocuments: [],
      };
      currentMessages = [...currentMessages, reply];
      return jsonResponse({ message: reply, mailed: false });
    }
    if (sub === 'messages' && rest[3] === 'error-reports' && method === 'POST') {
      return new Response(null, { status: 204 });
    }
    return jsonResponse({ error: 'not served by the fake' }, 404);
  });
  vi.stubGlobal('fetch', fetchFake);
  return { requests };
}

function renderDetailPage(): void {
  render(
    <MemoryRouter initialEntries={['/inquiries/inquiry-1']}>
      <Routes>
        <Route path="/inquiries/:inquiryId" element={<InquiryDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function requestsOf(requests: readonly RecordedRequest[], method: string, pathSuffix: string): RecordedRequest[] {
  return requests.filter((request) => request.method === method && request.path.endsWith(pathSuffix));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('inquiry detail actions', () => {
  it('shows Japan-time message times and date headings at Japan-day boundaries', async () => {
    vi.stubEnv('TZ', 'UTC');
    installFakeInquiryPort([visitorMessage, boundaryAiMessage, boundaryStaffMessage]);
    renderDetailPage();

    await screen.findByText(visitorMessage.body);

    expect(screen.getByText((_, element) => element?.textContent === '訪問者 · 20:58')).toBeTruthy();
    expect(screen.getByText((_, element) => element?.textContent === 'AI · 23:59')).toBeTruthy();
    expect(screen.getByText((_, element) => element?.textContent === '担当者 · 00:00')).toBeTruthy();
    const dateHeadings = screen.getAllByRole('heading');
    expect(dateHeadings.filter(({ textContent }) => textContent === '12/28')).toHaveLength(1);
    expect(dateHeadings.filter(({ textContent }) => textContent === '12/29')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: '12/28 23:59' })).toBeNull();
    expect(screen.queryByRole('heading', { name: '12/29 00:00' })).toBeNull();
  });

  it('sends a reply from the detail and shows it in the conversation', async () => {
    const network = installFakeInquiryPort([visitorMessage, aiMessage]);
    renderDetailPage();
    await screen.findByText(visitorMessage.body);

    fireEvent.change(screen.getByRole('textbox', { name: '返信' }), { target: { value: '担当者からご連絡します。' } });
    fireEvent.click(screen.getByRole('button', { name: /送信/ }));

    await waitFor(() => {
      const posted = requestsOf(network.requests, 'POST', '/inquiry-1/messages');
      expect(posted).toHaveLength(1);
      expect(posted[0]?.body).toEqual({ body: '担当者からご連絡します。' });
      expect(screen.getByText('担当者からご連絡します。')).toBeTruthy();
    });
  });

  it('deletes the inquiry only after confirmation', async () => {
    const network = installFakeInquiryPort([visitorMessage]);
    renderDetailPage();
    await screen.findByText(visitorMessage.body);

    fireEvent.click(screen.getByRole('button', { name: /^削除$/ }));
    const dialog = await screen.findByRole('dialog');
    expect(requestsOf(network.requests, 'DELETE', '/inquiry-1')).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole('button', { name: /キャンセル/ }));
    expect(requestsOf(network.requests, 'DELETE', '/inquiry-1')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /^削除$/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /削除する/ }));
    await waitFor(() => expect(requestsOf(network.requests, 'DELETE', '/inquiry-1')).toHaveLength(1));
  });

  it('chooses the person in charge from the candidates', async () => {
    const network = installFakeInquiryPort([visitorMessage]);
    renderDetailPage();
    await screen.findByText(visitorMessage.body);

    const assignee = screen.getByLabelText('担当者');
    for (const candidate of candidates) {
      expect(within(assignee).getByRole('option', { name: candidate.displayName })).toBeTruthy();
    }
    for (const [index, chosen] of candidates.entries()) {
      fireEvent.change(assignee, { target: { value: chosen.userId } });

      await waitFor(() => {
        const puts = requestsOf(network.requests, 'PUT', '/inquiry-1/assignee');
        expect(puts).toHaveLength(index + 1);
        expect(puts[index]?.body).toEqual({ assigneeUserId: chosen.userId });
      });
    }
  });

  it('marks an AI answer as wrong by reporting that message', async () => {
    const network = installFakeInquiryPort([visitorMessage, aiMessage]);
    renderDetailPage();
    await screen.findByText(aiMessage.body);

    fireEvent.click(screen.getByRole('button', { name: /誤り/ }));

    await waitFor(() => expect(requestsOf(network.requests, 'POST', '/message-2/error-reports')).toHaveLength(1));
  });

  it('shows no reply record and no sample text when the inquiry has no messages', async () => {
    installFakeInquiryPort([]);
    renderDetailPage();
    expect(await screen.findByRole('heading', { name: '見出しに出る質問文' })).toBeTruthy();
    expect(screen.queryByText(visitorMessage.body)).toBeNull();
    expect(screen.queryByText(aiMessage.body)).toBeNull();
    expect(screen.queryAllByRole('button', { name: /誤り/ })).toHaveLength(0);
  });
});
