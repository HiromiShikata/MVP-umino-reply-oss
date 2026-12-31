import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InvitationForm } from './adapter/presentation/InvitationForm';
import { InvitationPage } from './index';

afterEach(() => vi.restoreAllMocks());
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('invitation', () => {
  it('shows the company, fixed email and a 12-character password rule, then joins', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json({
          tenantName: '株式会社星砂ラボ',
          roleName: '担当者',
          email: 'fixed@example.com',
          expiresAt: '2099-01-01T00:00:00Z',
        }),
      )
      .mockResolvedValueOnce(json({ user: {} }));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <MemoryRouter initialEntries={['/invite/token']}>
        <Routes>
          <Route path="/invite/:invitationToken" element={<InvitationPage />} />
          <Route path="/account" element={<p>account</p>} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('株式会社星砂ラボ')).toBeTruthy());
    expect(screen.getByLabelText('メールアドレス').textContent).toBe('fixed@example.com');
    expect((screen.getByLabelText('パスワード') as HTMLInputElement).minLength).toBeGreaterThanOrEqual(12);
    fireEvent.change(screen.getByLabelText('名前'), { target: { value: '担当者' } });
    fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: 'abcdefghijkl' } });
    fireEvent.submit(screen.getByLabelText('招待の受け入れ'));
    await waitFor(() => expect(screen.getByText('account')).toBeTruthy());
  });

  it('shows an unavailable invitation without a form', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: { code: 'not_found', message: '招待は利用できません。' } }, 404)),
    );
    render(
      <MemoryRouter initialEntries={['/invite/bad']}>
        <Routes>
          <Route path="/invite/:invitationToken" element={<InvitationPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('招待は利用できません。')).toBeTruthy());
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('shows a long invitation email address as whole text, not as a scrolled input value', () => {
    const longEmail = 'invited.staff.member.with.a.long.address@accounts.subsidiary-example.co.jp';
    render(<InvitationForm email={longEmail} busy={false} error={null} onSubmit={() => undefined} />);
    expect(screen.getByLabelText('メールアドレス').textContent).toBe(longEmail);
  });

  it('submits the invitation form values', () => {
    const onSubmit = vi.fn();
    render(<InvitationForm email="fixed@example.com" busy={false} error={null} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('名前'), { target: { value: ' 担当者 ' } });
    fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: 'abcdefghijkl' } });
    fireEvent.submit(screen.getByLabelText('招待の受け入れ'));
    expect(onSubmit).toHaveBeenCalledWith('担当者', 'abcdefghijkl');
  });
});
