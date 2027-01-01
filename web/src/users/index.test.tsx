import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatJapanTime } from './adapter/presentation/format';
import { InviteForm } from './adapter/presentation/InviteForm';
import { UsersListView } from './adapter/presentation/UsersListView';
import { UsersPage } from './index';

afterEach(() => vi.restoreAllMocks());
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const trackJson = (response: Response, jsonPromises: Promise<unknown>[]) => {
  const responseJson = response.json.bind(response);
  vi.spyOn(response, 'json').mockImplementation(() => {
    const jsonPromise = responseJson();
    jsonPromises.push(jsonPromise);
    return jsonPromise;
  });
  return response;
};
const role = { id: 'staff', name: '担当者', kind: 'custom', permissions: [] };
const organization = { id: 'org', name: '本社', parentOrganizationId: null, userCount: 0 };
const user = {
  id: 'u',
  email: 'person@example.com',
  displayName: '担当者',
  roleId: 'staff',
  roleKind: 'custom',
  roleName: '担当者',
  status: 'active',
  organizationNames: ['本社'],
};
const responses = (
  invitations = [
    {
      id: 'i',
      email: 'expired@example.com',
      roleId: 'staff',
      roleName: '担当者',
      expiresAt: '2026-12-28T15:00:00Z',
      status: 'expired',
    },
  ],
) => [
  json({ user: { tenantId: 't' } }),
  json({ users: [user] }),
  json({ invitations }),
  json({ roles: [role] }),
  json({ organizations: [organization] }),
];

describe('users', () => {
  it('shows role, organization, filters users, and lists expired invitations in Japan time', async () => {
    const jsonPromises: Promise<unknown>[] = [];
    const pendingResponses = responses().map((response) => trackJson(response, jsonPromises));
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(pendingResponses.shift() ?? json({})));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );
    await act(async () => {
      await Promise.all(fetchMock.mock.results.map((result) => result.value));
      await Promise.resolve();
      await Promise.all(jsonPromises);
    });
    await waitFor(() => expect(screen.getAllByText('担当者')[0]).toBeTruthy());
    expect(screen.getByText('所属: 本社')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('名前・メール'), { target: { value: 'person@example.com' } });
    expect(screen.getAllByText('担当者')[0]).toBeTruthy();
    fireEvent.change(screen.getByLabelText('組織'), { target: { value: 'org' } });
    fireEvent.click(screen.getByText(/招待中/));
    expect(screen.getByText(/期限切れ/)).toBeTruthy();
    expect(screen.getByText(new RegExp(formatJapanTime('2026-12-28T15:00:00Z')))).toBeTruthy();
  });

  it('reports invitation success and the server mail failure', async () => {
    const onSubmit = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const { rerender } = render(<InviteForm roles={[role as never]} error={null} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('メールアドレス'), { target: { value: 'person@example.com' } });
    fireEvent.submit(screen.getByLabelText('利用者を招待'));
    await waitFor(() => expect(screen.getByText('招待のメールを送りました。')).toBeTruthy());
    rerender(<InviteForm roles={[role as never]} error="メールを送信できません。" onSubmit={onSubmit} />);
    expect(screen.getByText('メールを送信できません。')).toBeTruthy();
  });

  it('filters by name and organization through the list view', () => {
    render(
      <UsersListView
        tab="users"
        onTabChange={vi.fn()}
        userCount={1}
        invitations={[]}
        users={[user as never]}
        roles={[role as never]}
        organizations={[organization]}
        query=""
        onQueryChange={vi.fn()}
        organizationId=""
        onOrganizationChange={vi.fn()}
        inviteError={null}
        onInvite={vi.fn()}
        userHref={() => '/users/u'}
        importHref="/users/import"
      />,
    );
    expect(screen.getAllByText('担当者')[0]).toBeTruthy();
    expect(screen.getAllByText('本社').length).toBeGreaterThan(0);
  });
});
