import '@testing-library/jest-dom/vitest';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WebSettingsDto } from '../../../../../src/contract/v1/dto';
import { WebSettingsForm } from './WebSettingsForm';

const draft: WebSettingsDto = {
  siteCode: 'sample-kobo',
  allowedOrigins: ['sample-kobo.example.com', 'shop.example.org'],
  acceptingState: 'accepting',
  organizationId: null,
};

const renderForm = (overrides: Partial<Parameters<typeof WebSettingsForm>[0]> = {}) =>
  render(
    <WebSettingsForm
      draft={draft}
      onDraftChange={vi.fn()}
      addError={null}
      onAddOrigin={vi.fn()}
      saving={false}
      message={null}
      onSave={vi.fn()}
      {...overrides}
    />,
  );

const embedCode = () =>
  `<script\n  src="${window.location.origin}/embed.js"\n  data-site-code="${draft.siteCode}"\n  async></script>`;

const visibleText = (): string =>
  [
    document.body.textContent ?? '',
    ...[...document.querySelectorAll('input, textarea')].map((el) => (el as HTMLInputElement).value),
  ].join('\n');

describe('WebSettingsForm criteria (design 10-settings-web)', () => {
  it('lets the operator choose a responsible organization or 指定なし', () => {
    const onDraftChange = vi.fn();
    renderForm({ organizations: [{ id: 'org-sales', name: '営業部' }], onDraftChange } as never);

    expect(screen.getByLabelText('担当の組織')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('担当の組織'), { target: { value: 'org-sales' } });
    expect(onDraftChange).toHaveBeenCalledWith({ ...draft, organizationId: 'org-sales' });
    fireEvent.change(screen.getByLabelText('担当の組織'), { target: { value: '' } });
    expect(onDraftChange).toHaveBeenLastCalledWith({ ...draft, organizationId: null });
  });

  it('shows the Web の受付 switch on while the widget is accepting', () => {
    renderForm();

    expect(screen.getByRole('switch', { name: 'Web の受付' })).toHaveAttribute('aria-checked', 'true');
  });

  it('shows the Web の受付 switch off while the widget is paused', () => {
    renderForm({ draft: { ...draft, acceptingState: 'paused', organizationId: null } });

    expect(screen.getByRole('switch', { name: 'Web の受付' })).toHaveAttribute('aria-checked', 'false');
  });

  it('lists each allowed origin under the 許可するサイト heading', () => {
    renderForm();

    expect(screen.getByRole('heading', { name: '許可するサイト' })).toBeTruthy();
    expect(screen.getByText('sample-kobo.example.com')).toBeTruthy();
    expect(screen.getByText('shop.example.org')).toBeTruthy();
  });

  it('gives each allowed origin its own 削除 button', () => {
    renderForm();

    expect(screen.getByRole('button', { name: 'sample-kobo.example.com を削除' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'shop.example.org を削除' })).toBeTruthy();
  });

  it('removes the origin whose 削除 button is pressed, through onDraftChange', () => {
    const onDraftChange = vi.fn();
    renderForm({ onDraftChange });

    fireEvent.click(screen.getByRole('button', { name: 'sample-kobo.example.com を削除' }));

    expect(onDraftChange).toHaveBeenCalledWith({ ...draft, allowedOrigins: ['shop.example.org'] });
  });

  it('shows the サイトを追加 button', () => {
    renderForm();

    expect(screen.getByRole('button', { name: 'サイトを追加' })).toBeTruthy();
  });

  it('shows the whole embed code block for the site, with the script src and async attribute', () => {
    renderForm();

    const codeSection = screen.getByRole('heading', { name: 'サイトに貼るコード' }).parentElement;
    expect(codeSection?.querySelector('pre')?.textContent).toBe(embedCode());
  });

  it('shows the コピー button beside the embed code', () => {
    renderForm();

    expect(screen.getByRole('button', { name: 'コピー' })).toBeTruthy();
  });

  it('does not show the fixed handoff sentence on the Web settings screen', () => {
    renderForm();

    expect(visibleText()).not.toContain(
      'こちらではお答えできないため、担当者からご連絡します。メールアドレスか電話番号をお聞かせください。',
    );
  });

  it('shows the 保存 button and calls onSave once when it is pressed', () => {
    const onSave = vi.fn();
    renderForm({ onSave });

    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
