import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { RoleForm } from './RoleForm';

const newRoleProps = { role: null, held: ['RoleManagement'], message: null, onSave: async () => true } as const;

const renderForm = () =>
  render(
    <MemoryRouter>
      <RoleForm {...newRoleProps} />
    </MemoryRouter>,
  );

describe('RoleForm name entry', () => {
  it('tells the user what to enter while the role name is empty, and removes it once a name is typed', () => {
    renderForm();
    const submit = screen.getByText('作成') as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(screen.getByText('ロール名を入力してください')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('ロール名'), { target: { value: '担当者' } });
    expect(submit.disabled).toBe(false);
    expect(screen.queryByText('ロール名を入力してください')).toBeNull();
  });

  it('shows the same reason when only spaces are typed', () => {
    renderForm();
    fireEvent.change(screen.getByLabelText('ロール名'), { target: { value: '   ' } });
    expect((screen.getByText('作成') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('ロール名を入力してください')).toBeTruthy();
  });
});
