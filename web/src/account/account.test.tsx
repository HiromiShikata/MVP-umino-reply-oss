import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AccountProfileForm } from './adapter/presentation/AccountProfileForm';
import { PasswordChangeForm } from './adapter/presentation/PasswordChangeForm';

describe('account forms', () => {
  it('submits a profile update', () => {
    const onSubmit = vi.fn();
    render(
      <AccountProfileForm
        displayName="担当者"
        email="person@example.com"
        state={{ kind: 'idle' }}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.change(screen.getByLabelText('名前'), { target: { value: ' 新しい名前 ' } });
    fireEvent.submit(screen.getByLabelText('アカウント'));
    expect(onSubmit.mock.calls[0]).toEqual(['新しい名前', 'person@example.com']);
  });

  it.each([
    { state: { kind: 'failed' as const, message: '保存できません。' }, message: '保存できません。' },
    { state: { kind: 'changed' as const }, message: '保存しました。' },
  ])('renders profile state', ({ state, message }) => {
    render(<AccountProfileForm displayName="担当者" email="person@example.com" state={state} onSubmit={vi.fn()} />);
    expect(screen.getByText(message)).toBeTruthy();
  });

  it('validates password length and confirmation before submitting', () => {
    const onSubmit = vi.fn();
    render(<PasswordChangeForm state={{ kind: 'idle' }} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('現在のパスワード'), { target: { value: 'old-password' } });
    fireEvent.change(screen.getByLabelText('新しいパスワード'), { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText('新しいパスワード（確認）'), { target: { value: 'short' } });
    fireEvent.submit(screen.getByRole('form'));
    expect(screen.getByRole('alert').textContent).toContain('12 文字以上');
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('新しいパスワード'), { target: { value: 'long-password' } });
    fireEvent.change(screen.getByLabelText('新しいパスワード（確認）'), { target: { value: 'different-password' } });
    fireEvent.submit(screen.getByRole('form'));
    expect(screen.getByRole('alert').textContent).toContain('違います');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits a valid password change and renders its error state', () => {
    const onSubmit = vi.fn();
    render(
      <PasswordChangeForm state={{ kind: 'failed', message: '現在のパスワードが違います。' }} onSubmit={onSubmit} />,
    );
    fireEvent.change(screen.getByLabelText('現在のパスワード'), { target: { value: 'old-password' } });
    fireEvent.change(screen.getByLabelText('新しいパスワード'), { target: { value: 'new-password' } });
    fireEvent.change(screen.getByLabelText('新しいパスワード（確認）'), { target: { value: 'new-password' } });
    fireEvent.submit(screen.getByRole('form'));
    expect(onSubmit).toHaveBeenCalledWith('old-password', 'new-password');
    expect(screen.getByRole('alert').textContent).toContain('現在のパスワードが違います。');
  });
});
