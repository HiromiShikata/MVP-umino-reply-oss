import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OrganizationManagement } from './adapter/presentation/OrganizationManagement';

const organizations = [
  { id: 'org-hq', name: '本社', parentOrganizationId: null, userCount: 2 },
  { id: 'org-sales', name: '営業部', parentOrganizationId: 'org-hq', userCount: 0 },
];

describe('organization list', () => {
  it('lists every organization flat with its user count', () => {
    render(<OrganizationManagement organizations={organizations} loading={false} message={null} onWrite={vi.fn()} />);
    expect(screen.getAllByText('組織').length).toBeGreaterThan(1);
    expect(screen.getByText('利用者')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
    expect(screen.queryByText('利用者 2')).toBeNull();
    expect(screen.getByText('営業部')).toBeTruthy();
  });

  it('reaches edit and delete from each organization', () => {
    const onWrite = vi.fn(() => Promise.resolve(true));
    render(<OrganizationManagement organizations={organizations} loading={false} message={null} onWrite={onWrite} />);
    fireEvent.click(screen.getByRole('button', { name: '営業部を削除' }));
    fireEvent.click(screen.getByRole('button', { name: '実行' }));
    expect(onWrite).toHaveBeenCalledWith('DELETE', '/organizations/org-sales');
    fireEvent.click(screen.getByRole('button', { name: '営業部を編集' }));
    expect(screen.getByText('組織を編集')).toBeTruthy();
  });
});
