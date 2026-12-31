import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AdminTenantList } from './AdminTenantList';

const renderList = () =>
  render(
    <MemoryRouter>
      <AdminTenantList tenants={[]} message={null} loaded onCreate={async () => true} />
    </MemoryRouter>,
  );

describe('AdminTenantList create dialog', () => {
  it('tells the operator what to enter while the company name or owner email is blank', () => {
    renderList();
    fireEvent.click(screen.getByText('テナントを追加'));
    const create = screen.getByText('作成') as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    expect(screen.getByText('会社名と所有者メールアドレスを入力してください')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('会社名'), { target: { value: '株式会社星砂ラボ' } });
    expect(screen.getByText('会社名と所有者メールアドレスを入力してください')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('所有者メールアドレス'), {
      target: { value: 'owner@example.com' },
    });
    expect(create.disabled).toBe(false);
    expect(screen.queryByText('会社名と所有者メールアドレスを入力してください')).toBeNull();
  });

  it('calls onCreate with the trimmed values once both are filled', () => {
    const onCreate = vi.fn(async () => true);
    render(
      <MemoryRouter>
        <AdminTenantList tenants={[]} message={null} loaded onCreate={onCreate} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('テナントを追加'));
    fireEvent.change(screen.getByPlaceholderText('会社名'), { target: { value: ' 株式会社星砂ラボ ' } });
    fireEvent.change(screen.getByPlaceholderText('所有者メールアドレス'), { target: { value: ' owner@example.com ' } });
    fireEvent.click(screen.getByText('作成'));
    expect(onCreate).toHaveBeenCalledWith('株式会社星砂ラボ', 'owner@example.com');
  });
});
