import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UserDetailView, type UserDetailViewProps } from './UserDetailView';

const baseProps: UserDetailViewProps = {
  email: 'staff@example.com',
  displayName: '担当者',
  suspended: false,
  roleId: 'role-staff',
  roles: [
    { id: 'role-staff', name: '担当者' },
    { id: 'role-owner', name: 'Owner' },
  ],
  onRoleChange: () => undefined,
  organizations: [
    { id: 'org-hq', name: '本社' },
    { id: 'org-sales', name: '営業部' },
    { id: 'org-development', name: '開発' },
  ],
  organizationIds: ['org-hq', 'org-sales'],
  onToggleOrganization: () => undefined,
  viewableIds: ['org-sales', 'org-development'],
  onToggleViewable: () => undefined,
  message: null,
  busy: false,
  onToggleSuspension: () => undefined,
  onSave: () => undefined,
  backHref: '/users',
};

describe('UserDetailView', () => {
  it('shows the back link, heading, profile fields, multiple memberships, and viewable rows', () => {
    render(<UserDetailView {...baseProps} />);
    expect(screen.getByRole('link', { name: '利用者' }).getAttribute('href')).toBe('/users');
    expect(screen.getByRole('heading', { name: '担当者' })).toBeTruthy();
    expect(screen.getByText('名前')).toBeTruthy();
    expect(screen.getByText('staff@example.com')).toBeTruthy();
    expect((screen.getByRole('combobox', { name: 'ロール' }) as HTMLSelectElement).value).toBe('role-staff');
    expect((screen.getByRole('checkbox', { name: '本社' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: '営業部' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole('heading', { name: '閲覧できる組織' })).toBeTruthy();
    expect(screen.getAllByText('下の組織も含む')).toHaveLength(2);
    expect(screen.getByText('組織を追加')).toBeTruthy();
    expect(screen.getByRole('button', { name: '利用を停止' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '保存' })).toBeTruthy();
  });

  it('supports changing role, membership, viewable organizations, and saving', () => {
    const onRoleChange = vi.fn(),
      onToggleOrganization = vi.fn(),
      onToggleViewable = vi.fn(),
      onSave = vi.fn();
    render(
      <UserDetailView
        {...baseProps}
        onRoleChange={onRoleChange}
        onToggleOrganization={onToggleOrganization}
        onToggleViewable={onToggleViewable}
        onSave={onSave}
      />,
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'ロール' }), { target: { value: 'role-owner' } });
    fireEvent.click(screen.getByRole('checkbox', { name: '開発' }));
    fireEvent.click(screen.getByRole('button', { name: '営業部を外す' }));
    fireEvent.click(screen.getByText('組織を追加'));
    fireEvent.click(screen.getByRole('button', { name: '本社' }));
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(onRoleChange).toHaveBeenCalledWith('role-owner');
    expect(onToggleOrganization).toHaveBeenCalledWith('org-development');
    expect(onToggleViewable).toHaveBeenCalledWith('org-sales');
    expect(onToggleViewable).toHaveBeenCalledWith('org-hq');
    expect(onSave).toHaveBeenCalledOnce();
  });

  it('shows resume and suspended status for a suspended user', () => {
    render(<UserDetailView {...baseProps} suspended />);
    expect(screen.getByText('利用停止中')).toBeTruthy();
    expect(screen.getByRole('button', { name: '利用を再開' })).toBeTruthy();
  });
});
