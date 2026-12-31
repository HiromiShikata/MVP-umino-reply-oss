import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { InviteForm } from './InviteForm';

const roles = [{ id: 'role-staff', name: '担当者', kind: 'custom', permissions: [], userCount: 0 }] as const;

const renderForm = () => render(<InviteForm roles={roles} error={null} onSubmit={async () => true} />);

describe('InviteForm email entry', () => {
  it('tells the user what to enter while the email is empty, and removes it once an email is typed', () => {
    renderForm();
    const submit = screen.getByText('招待する') as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(screen.getByText('メールアドレスを入力してください')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('メールアドレス'), { target: { value: 'staff@example.com' } });
    expect(submit.disabled).toBe(false);
    expect(screen.queryByText('メールアドレスを入力してください')).toBeNull();
  });

  it('shows the same reason when only spaces are typed', () => {
    renderForm();
    fireEvent.change(screen.getByLabelText('メールアドレス'), { target: { value: '   ' } });
    expect((screen.getByText('招待する') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('メールアドレスを入力してください')).toBeTruthy();
  });
});
