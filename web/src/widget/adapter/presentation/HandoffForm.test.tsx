import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HandoffForm } from './HandoffForm';

describe('HandoffForm contact entry', () => {
  it('shows one optional name input and one contact input, with no separate email or phone input', () => {
    render(<HandoffForm state="idle" onSubmit={() => undefined} />);
    expect(screen.getByLabelText('お名前（任意）')).toBeTruthy();
    expect(screen.getByLabelText('メールアドレスか電話番号')).toBeTruthy();
    expect(screen.queryByLabelText('メールアドレス')).toBeNull();
    expect(screen.queryByLabelText('電話番号')).toBeNull();
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
  });

  it('shows a 送信 button', () => {
    render(<HandoffForm state="idle" onSubmit={() => undefined} />);
    expect(screen.getByRole('button', { name: '送信' })).toBeTruthy();
  });

  it('keeps the 送信 button disabled while the contact input is blank, even with a name typed', () => {
    render(<HandoffForm state="idle" onSubmit={() => undefined} />);
    const button = screen.getByRole('button', { name: '送信' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('お名前（任意）'), { target: { value: '山田' } });
    expect(button.disabled).toBe(true);
  });

  it('tells the visitor what to enter while the contact input is blank, and removes it once typed', () => {
    render(<HandoffForm state="idle" onSubmit={() => undefined} />);
    expect(screen.getByText('メールアドレスか電話番号を入力してください')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('メールアドレスか電話番号'), { target: { value: 'visitor@example.com' } });
    expect(screen.queryByText('メールアドレスか電話番号を入力してください')).toBeNull();
  });

  it('enables the 送信 button once the contact input has a value', () => {
    render(<HandoffForm state="idle" onSubmit={() => undefined} />);
    fireEvent.change(screen.getByLabelText('メールアドレスか電話番号'), { target: { value: 'visitor@example.com' } });
    expect((screen.getByRole('button', { name: '送信' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('submits the typed name and the one typed contact value', () => {
    const onSubmit = vi.fn();
    render(<HandoffForm state="idle" onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('お名前（任意）'), { target: { value: '山田' } });
    fireEvent.change(screen.getByLabelText('メールアドレスか電話番号'), { target: { value: '090-1234-5678' } });
    fireEvent.click(screen.getByRole('button', { name: '送信' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submitted = JSON.stringify(onSubmit.mock.calls[0]?.[0]);
    expect(submitted).toContain('山田');
    expect(submitted).toContain('090-1234-5678');
  });
});
