import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiSessionUser } from '../../../src/contract/v1/dto';
import { AppShell } from '.';
import { useCurrentSession } from './adapter/repository/useCurrentSession';

vi.mock('./adapter/repository/useCurrentSession', () => ({
  signOutRequest: vi.fn(),
  useCurrentSession: vi.fn(),
}));

const sessionUser = (userPermissions: ApiSessionUser['permissions']): ApiSessionUser => ({
  id: 'user',
  email: 'user@example.test',
  displayName: '利用者',
  roleKind: 'custom',
  roleName: '担当者',
  tenantId: 'tenant',
  tenantName: 'テナント',
  permissions: userPermissions,
});

const renderSignedInShell = () => {
  vi.mocked(useCurrentSession).mockReturnValue({ kind: 'signedIn', user: sessionUser([]) });
  return render(
    <MemoryRouter initialEntries={['/inquiries']}>
      <AppShell />
    </MemoryRouter>,
  );
};

describe('application shell layout', () => {
  afterEach(cleanup);

  it('gives the side navigation a width of exactly 183px at the sm breakpoint', () => {
    renderSignedInShell();
    const nav = screen.getByRole('navigation', { name: '主な機能' });
    expect(nav.className).toContain('w-[183px]');
  });

  it('sets the shell grid column for the side navigation to 183px at the sm breakpoint', () => {
    const { container } = renderSignedInShell();
    const shellRoot = container.firstElementChild as HTMLElement | null;
    expect(shellRoot).not.toBeNull();
    expect(shellRoot?.className).toContain('sm:grid-cols-[183px_minmax(0,1fr)]');
  });

  it("shows the signed-in person's displayName in the header user menu trigger, not roleName", () => {
    renderSignedInShell();
    const trigger = screen.getByRole('button', { name: /利用者/ });
    expect(trigger.textContent).toContain('利用者');
    expect(trigger.textContent).not.toContain('担当者');
  });

  it('does not show roleName in the header user menu trigger', () => {
    renderSignedInShell();
    expect(screen.queryByRole('button', { name: /担当者/ })).toBeNull();
  });
});
