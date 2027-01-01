import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuditLogList } from '../audit-logs/adapter/presentation/AuditLogList';
import { RoleList } from '../roles/adapter/presentation/RoleList';
import { AdminTenantList } from './adapter/presentation/AdminTenantList';

const renderInRouter = (component: ReactNode) => render(<MemoryRouter>{component}</MemoryRouter>);

describe('designed administrative lists', () => {
  it('shows role columns, user counts, and the empty custom-role message', () => {
    renderInRouter(
      <RoleList
        roles={[{ id: 'owner', name: '管理者', kind: 'owner', permissions: ['InquiryHandling'], userCount: 4 }]}
        loading={false}
        message={null}
        onDelete={vi.fn(() => Promise.resolve(true))}
      />,
    );

    expect(screen.getAllByText('ロール').length).toBeGreaterThan(0);
    expect(screen.getAllByText('できること')).toBeTruthy();
    expect(screen.getAllByText('利用者')).toBeTruthy();
    expect(screen.getAllByText('4')).toBeTruthy();
    expect(screen.getAllByText('作成したロールはありません')).toBeTruthy();
  });

  it('shows audit columns, names, and the default operation filter', () => {
    renderInRouter(
      <AuditLogList
        data={{
          auditLogs: [
            {
              id: 'audit-1',
              occurredAt: '2026-01-02T03:04:05Z',
              actorUserId: 'user-1',
              actorName: '山田太郎',
              action: 'tenant.suspend',
              targetType: 'tenant',
              targetId: 'tenant-1',
              targetName: 'テスト会社',
              result: 'success',
            },
          ],
          limit: 50,
          offset: 0,
        }}
        message={null}
        query={{ from: null, to: null, actorUserId: null, action: null, limit: 50, offset: 0 }}
      />,
    );

    expect(screen.getAllByText('日時')).toBeTruthy();
    expect(screen.getAllByText('実行者')).toBeTruthy();
    expect(screen.getAllByText('操作')).toBeTruthy();
    expect(screen.getAllByText('対象')).toBeTruthy();
    expect(screen.getAllByText('山田太郎')).toBeTruthy();
    expect(screen.getAllByText('テスト会社')).toBeTruthy();
    expect(screen.getAllByText('テナントを停止')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'すべての操作', selected: true })).toBeTruthy();
  });

  it('shows tenant columns and usage values', () => {
    renderInRouter(
      <AdminTenantList
        tenants={[
          {
            id: 'tenant-1',
            name: 'テスト会社',
            status: 'active',
            createdAt: '2026-01-02',
            usage: { users: 4, inquiries: 8, calls: 12 },
          },
        ]}
        message={null}
        loaded={true}
        onCreate={vi.fn(() => Promise.resolve(true))}
      />,
    );

    expect(screen.getAllByText('会社名').length).toBeGreaterThan(0);
    expect(screen.getAllByText('稼働の状態').length).toBeGreaterThan(0);
    expect(screen.getAllByText('利用者').length).toBeGreaterThan(0);
    expect(screen.getAllByText('問い合わせ').length).toBeGreaterThan(0);
    expect(screen.getAllByText('通話').length).toBeGreaterThan(0);
    expect(screen.getAllByText('テスト会社').length).toBeGreaterThan(0);
    expect(screen.getAllByText('4').length).toBeGreaterThan(0);
    expect(screen.getAllByText('8').length).toBeGreaterThan(0);
    expect(screen.getAllByText('12').length).toBeGreaterThan(0);
  });

  it('shows the forbidden state with only a back button', () => {
    renderInRouter(
      <AdminTenantList
        tenants={[]}
        message="テナント一覧を取得できませんでした"
        loaded={false}
        status={403}
        onCreate={vi.fn(() => Promise.resolve(true))}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('権限がありません');
    expect(screen.getByRole('button', { name: '戻る' })).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(1);
  });
});
