import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ApiSessionUser,
  InquiryAssigneeCandidate,
  InquiryDetailResponse,
  InquirySummary,
} from '../../../src/contract/v1/dto';
import { InquiryDetailPage } from './index';

const signedInUser: ApiSessionUser = {
  id: 'user-self',
  email: 'self@example.test',
  displayName: 'テスト利用者',
  roleKind: 'custom',
  roleName: '担当者',
  tenantId: 'tenant-1',
  tenantName: 'テスト会社',
  permissions: ['InquiryHandling'],
};

const candidatesOfTwo: readonly InquiryAssigneeCandidate[] = [
  { userId: 'user-a', displayName: '担当 太郎' },
  { userId: 'user-b', displayName: '担当 花子' },
];

const candidatesWithSelf: readonly InquiryAssigneeCandidate[] = [
  { userId: 'user-a', displayName: '担当 太郎' },
  { userId: 'user-self', displayName: 'テスト利用者' },
  { userId: 'user-b', displayName: '担当 花子' },
];

const inquiryWithAssignee = (assignee: InquirySummary['assignee']): InquirySummary => ({
  id: 'inq-1',
  channel: 'web',
  status: 'todo',
  createdAt: '2026-12-01T00:00:00.000Z',
  organizationId: null,
  organizationName: null,
  assignee,
  question: 'テスト用の質問',
  handoffReason: null,
});

const detailBody = (assignee: InquirySummary['assignee']): InquiryDetailResponse => ({
  inquiry: inquiryWithAssignee(assignee),
  messages: [],
  handoff: null,
  call: null,
});

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

const stubApi = (assignee: InquirySummary['assignee'], candidates: readonly InquiryAssigneeCandidate[]) => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    if (pathname.endsWith('/assignee-candidates')) {
      return jsonResponse({ candidates });
    }
    if (pathname.endsWith('/inquiries/inq-1/assignee') && method === 'PUT') {
      return jsonResponse(detailBody(assignee));
    }
    if (pathname.endsWith('/inquiries/inq-1')) {
      return jsonResponse(detailBody(assignee));
    }
    return jsonResponse({ user: signedInUser });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderInquiryDetail = async () => {
  window.history.pushState({}, '', '/inquiries/inq-1');
  render(
    <MemoryRouter initialEntries={['/inquiries/inq-1']}>
      <Routes>
        <Route path="/inquiries/:inquiryId" element={<InquiryDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText('テスト用の質問');
  return screen.findByRole('combobox', { name: '担当' });
};

const optionTexts = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((option) => option.textContent);

const findPutCall = (fetchMock: ReturnType<typeof stubApi>) => {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
  if (call === undefined) {
    throw new Error('no PUT request was sent');
  }
  const [input, init] = call;
  return { pathname: new URL(String(input), 'http://localhost').pathname, body: JSON.parse(String(init?.body)) };
};

describe('inquiry detail person-in-charge options', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows 未設定 first, then each candidate in the order returned', async () => {
    stubApi(null, candidatesOfTwo);
    const select = await renderInquiryDetail();
    await waitFor(() => {
      expect(optionTexts(select)).toEqual(['未設定', '担当 太郎', '担当 花子']);
    });
  });

  it("labels the signed-in user's own candidate with （自分）", async () => {
    stubApi(null, candidatesWithSelf);
    const select = await renderInquiryDetail();
    await waitFor(() => {
      expect(optionTexts(select)).toEqual(['未設定', '担当 太郎', 'テスト利用者（自分）', '担当 花子']);
    });
  });

  it('shows a current assignee missing from the candidates as a disabled option', async () => {
    stubApi({ userId: 'user-former', displayName: '退任テスト担当' }, candidatesOfTwo);
    const select = await renderInquiryDetail();
    await waitFor(() => {
      expect(optionTexts(select)).toContain('退任テスト担当');
    });
    const formerOption = within(select).getByRole('option', { name: '退任テスト担当' });
    expect(formerOption.hasAttribute('disabled')).toBe(true);
    expect((select as HTMLSelectElement).value).toBe('user-former');
  });

  it("sends PUT to the assignee path with the chosen candidate's userId", async () => {
    const fetchMock = stubApi(null, candidatesOfTwo);
    const select = await renderInquiryDetail();
    await waitFor(() => {
      expect(optionTexts(select)).toContain('担当 太郎');
    });
    fireEvent.change(select, { target: { value: 'user-a' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true);
    });
    expect(findPutCall(fetchMock)).toEqual({
      pathname: '/api/v1/tenants/tenant-1/inquiries/inq-1/assignee',
      body: { assigneeUserId: 'user-a' },
    });
  });

  it('sends a null assigneeUserId when 未設定 is chosen', async () => {
    const fetchMock = stubApi({ userId: 'user-a', displayName: '担当 太郎' }, candidatesOfTwo);
    const select = await renderInquiryDetail();
    await waitFor(() => {
      expect(optionTexts(select)).toContain('未設定');
    });
    fireEvent.change(select, { target: { value: '' } });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true);
    });
    expect(findPutCall(fetchMock).body).toEqual({ assigneeUserId: null });
  });
});
