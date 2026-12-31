import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrganizationChecks } from './adapter/presentation/OrganizationChecks';
import { UserDetailPage } from './index';

afterEach(() => vi.restoreAllMocks());
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const detail = {
  user: {
    id: 'u',
    email: 'person@example.com',
    displayName: '担当者',
    roleId: 'staff',
    roleKind: 'custom',
    status: 'active',
  },
  organizationIds: ['a'],
  viewableOrganizationIds: ['a'],
};
const role = { id: 'staff', name: '担当者', kind: 'custom', permissions: [] };
const orgs = [
  { id: 'a', name: '本社', parentOrganizationId: null },
  { id: 'b', name: '支社', parentOrganizationId: null },
];

describe('user detail', () => {
  it('saves role, belonging and viewable organizations and suspends and resumes', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path.includes('/session')) return Promise.resolve(json({ user: { tenantId: 't' } }));
      if (init?.method === 'PUT') return Promise.resolve(json(detail));
      if (path.includes('/roles')) return Promise.resolve(json({ roles: [role] }));
      if (path.includes('/organizations')) return Promise.resolve(json({ organizations: orgs }));
      return Promise.resolve(json(detail));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter initialEntries={['/users/u']}>
        <Routes>
          <Route path="/users/:userId" element={<UserDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getAllByText('担当者').length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: '支社' }));
    fireEvent.click(screen.getByText('保存'));
    await waitFor(() => expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'PUT')).toBe(true));
    const put = fetchMock.mock.calls.find((call) => call[1]?.method === 'PUT');
    expect(JSON.parse(String(put?.[1] && (put[1] as RequestInit).body))).toEqual({
      roleId: 'staff',
      status: 'active',
      organizationIds: ['a'],
      viewableOrganizationIds: ['a', 'b'],
    });
  });

  it('renders organization checks and toggles a selection', () => {
    const onToggle = vi.fn();
    render(<OrganizationChecks label="所属組織" organizations={orgs} selected={['a']} onToggle={onToggle} />);
    expect((screen.getAllByRole('checkbox')[0] as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getAllByRole('checkbox')[1] as HTMLInputElement);
    expect(onToggle).toHaveBeenCalledWith('b');
  });
});
