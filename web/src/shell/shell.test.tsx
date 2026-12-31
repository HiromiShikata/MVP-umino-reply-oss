import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiSessionUser } from '../../../src/contract/v1/dto';
import { AppShell } from '.';
import { BottomNavigation } from './adapter/presentation/BottomNavigation';
import { Header } from './adapter/presentation/Header';
import { MenuSheet } from './adapter/presentation/MenuSheet';
import { SideNavigation } from './adapter/presentation/SideNavigation';
import { UserMenu } from './adapter/presentation/UserMenu';
import { useCurrentSession } from './adapter/repository/useCurrentSession';
import type { NavigationItem } from './domain/NavigationItem';
import { BOTTOM_NAVIGATION_PATHS, NAVIGATION_ITEMS } from './domain/NavigationItem';

vi.mock('./adapter/repository/useCurrentSession', () => ({
  signOutRequest: vi.fn(),
  useCurrentSession: vi.fn(),
}));

const router = ({ children }: { children: React.ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;
const permissions: readonly (readonly [ApiSessionUser['permissions'][number], readonly NavigationItem['label'][]])[] = [
  ['InquiryHandling', ['問い合わせ']],
  ['CallRecordManagement', ['通話']],
  ['KnowledgeManagement', ['回答情報']],
  ['UserOrganizationManagement', ['利用者', '組織']],
  ['RoleManagement', ['ロール']],
  ['AuditLogViewing', ['操作記録']],
  ['ResponseSettings', ['設定']],
] as const;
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

describe('application shell navigation', () => {
  afterEach(cleanup);
  it('defines the desktop items and the four phone items', () => {
    expect(NAVIGATION_ITEMS.map((item) => item.label)).toEqual([
      '問い合わせ',
      '通話',
      '回答情報',
      '利用者',
      '組織',
      'ロール',
      '操作記録',
      '設定',
      'テナント',
    ]);
    expect(BOTTOM_NAVIGATION_PATHS).toEqual(['/inquiries', '/calls', '/knowledge', '/users']);
  });

  it('renders side, header and bottom navigation', () => {
    const onSignOut = vi.fn();
    render(
      <MemoryRouter>
        <Header userMenu={<UserMenu displayName="担当者" onSignOut={onSignOut} />} />
        <SideNavigation items={NAVIGATION_ITEMS} />
        <BottomNavigation items={NAVIGATION_ITEMS.slice(0, 4)} onMenu={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Stellar Dune Reply')).toBeTruthy();
    expect(screen.getByText('担当者')).toBeTruthy();
    expect(screen.getAllByText('問い合わせ').length).toBeGreaterThan(0);
    expect(screen.getByText('メニュー')).toBeTruthy();
  });

  it('renders the menu sheet items', () => {
    render(<MenuSheet items={NAVIGATION_ITEMS.slice(4)} onClose={vi.fn()} />, { wrapper: router });
    expect(screen.getByRole('dialog', { name: 'メニュー' })).toBeTruthy();
    expect(screen.getAllByText('組織').length).toBeGreaterThan(0);
  });

  it('covers the page above the bottom navigation with the design scrim', () => {
    render(<MenuSheet items={NAVIGATION_ITEMS.slice(4)} onClose={vi.fn()} />, { wrapper: router });
    const scrim = document.querySelector<HTMLElement>('div[data-state="open"].fixed');
    expect(scrim).not.toBeNull();
    expect(scrim?.classList.contains('bottom-16')).toBe(true);
    expect(scrim?.classList.contains('bg-black/80')).toBe(false);
    expect(scrim?.classList.contains('bg-[rgba(20,24,32,0.45)]')).toBe(true);
  });

  it('renders the user menu trigger', () => {
    const onSignOut = vi.fn();
    render(<UserMenu displayName="担当者" onSignOut={onSignOut} />, { wrapper: router });
    expect(screen.getByRole('button', { name: /担当者/ })).toBeTruthy();
  });

  it('shows the tenant link and no menu button for a SuperAdmin with no other phone items', () => {
    render(<BottomNavigation items={NAVIGATION_ITEMS.filter((item) => item.label === 'テナント')} onMenu={vi.fn()} />, {
      wrapper: router,
    });
    const navigation = screen.getByRole('navigation', { name: '主な機能（スマートフォン）' });
    expect(within(navigation).getByRole('link', { name: 'テナント' })).toBeTruthy();
    expect(within(navigation).queryByRole('button', { name: 'メニュー' })).toBeNull();
  });

  it.each(permissions)('shows only navigation items allowed by %s', (permission, labels) => {
    vi.mocked(useCurrentSession).mockReturnValue({ kind: 'signedIn', user: sessionUser([permission]) });
    render(
      <MemoryRouter initialEntries={['/inquiries']}>
        <AppShell />
      </MemoryRouter>,
    );
    const sideNavigation = within(screen.getByRole('navigation', { name: '主な機能' }));
    for (const label of labels) {
      expect(sideNavigation.getByRole('link', { name: label })).toBeTruthy();
    }
    for (const item of NAVIGATION_ITEMS.filter((item) => !labels.includes(item.label))) {
      expect(sideNavigation.queryByRole('link', { name: item.label })).toBeNull();
    }
  });

  it('shows no tenant navigation for a SuperAdmin session', () => {
    vi.mocked(useCurrentSession).mockReturnValue({
      kind: 'signedIn',
      user: sessionUser([]),
    });
    render(
      <MemoryRouter initialEntries={['/inquiries']}>
        <AppShell />
      </MemoryRouter>,
    );
    expect(screen.queryByText('問い合わせ')).toBeNull();
    expect(screen.queryByText('通話')).toBeNull();
  });
});
