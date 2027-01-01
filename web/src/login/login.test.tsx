import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginForm } from './adapter/presentation/LoginForm';
import { LoginPage } from './index';

afterEach(() => vi.restoreAllMocks());

describe('login', () => {
  it('submits trimmed email and password', () => {
    const onSubmit = vi.fn();
    render(<LoginForm state={{ kind: 'idle' }} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('メールアドレス'), { target: { value: ' person@example.com ' } });
    fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: 'password' } });
    fireEvent.submit(screen.getByLabelText('ログイン'));
    expect(onSubmit).toHaveBeenCalledWith('person@example.com', 'password');
  });

  it('shows the rejected sign-in message', () => {
    render(<LoginForm state={{ kind: 'failed', message: '認証に失敗しました。' }} onSubmit={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toContain('認証に失敗しました。');
  });

  it('keeps the login form usable when the auth config cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    render(<LoginPage />, {
      wrapper: ({ children }) => <MemoryRouter initialEntries={['/login']}>{children}</MemoryRouter>,
    });
    await waitFor(() => expect(screen.getByLabelText('ログイン')).toBeTruthy());
  });

  it('redirects after successful sign-in', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: {} }), { status: 200 })));
    render(<LoginPage />, {
      wrapper: ({ children }) => <MemoryRouter initialEntries={['/login']}>{children}</MemoryRouter>,
    });
    fireEvent.change(screen.getByLabelText('メールアドレス'), { target: { value: 'person@example.com' } });
    fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: 'password' } });
    fireEvent.submit(screen.getByLabelText('ログイン'));
    await waitFor(() => expect(screen.queryByRole('form')).not.toBeTruthy());
  });
});
