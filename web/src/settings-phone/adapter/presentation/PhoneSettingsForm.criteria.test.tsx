import '@testing-library/jest-dom/vitest';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhoneSettingsDto } from '../../../../../src/contract/v1/dto';
import { PhoneSettingsForm } from './PhoneSettingsForm';

const draft = {
  phoneNumbers: ['050-0000-0000', '050-0000-0001'],
  receptionStartTime: '9:00',
  receptionEndTime: '22:00',
  greetingText: 'お電話ありがとうございます。株式会社星砂ラボです。',
  recordingConsentText: '通話内容を録音してもよろしいでしょうか。',
  transcriptConsentText: '通話内容を文字にして対応に利用してもよろしいでしょうか。',
  outOfHoursGuidance: '',
  handoffDestination: null,
} as unknown as PhoneSettingsDto;

const renderForm = (overrides: Partial<Parameters<typeof PhoneSettingsForm>[0]> = {}) =>
  render(
    <PhoneSettingsForm
      draft={draft}
      onDraftChange={vi.fn()}
      saving={false}
      message={null}
      onSave={vi.fn()}
      {...overrides}
    />,
  );

const visibleText = (): string =>
  [
    document.body.textContent ?? '',
    ...[...document.querySelectorAll('input, textarea')].map((el) => (el as HTMLInputElement).value),
  ].join('\n');

const expectVisibleText = (text: string) => {
  expect(visibleText()).toContain(text);
};

describe('PhoneSettingsForm criteria (design 11-settings-phone)', () => {
  it('lets the operator choose a responsible organization or 指定なし', () => {
    const onDraftChange = vi.fn();
    renderForm({ organizations: [{ id: 'org-sales', name: '営業部' }], onDraftChange } as never);

    expect(screen.getByLabelText('担当の組織')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('担当の組織'), { target: { value: 'org-sales' } });
    expect(onDraftChange).toHaveBeenCalledWith({ ...draft, organizationId: 'org-sales' });
    expect(screen.getByRole('option', { name: '指定なし（Owner だけが見られます）' })).toBeTruthy();
  });

  it('does not offer phone-number registration and explains an empty list', () => {
    renderForm({ draft: { ...draft, phoneNumbers: [] } });

    expect(screen.queryByRole('button', { name: '番号を追加' })).toBeNull();
    expect(screen.getByText('電話番号はまだありません')).toBeTruthy();
  });

  it('shows the phone number with the 受付中 status when a number is set', () => {
    renderForm();

    expectVisibleText('050-0000-0000');
    expectVisibleText('050-0000-0001');
    expect(screen.getAllByText('受付中')).toHaveLength(2);
  });

  it('shows the 受付時間 as 9:00 to 22:00 (corrected requirement: Japan time 9:00-22:00)', () => {
    renderForm();

    expect(screen.getByText('受付時間')).toBeTruthy();
    expectVisibleText('9:00');
    expectVisibleText('22:00');
  });

  it('shows the 引き継ぎ先の電話番号 field as a tel input', () => {
    renderForm();

    expect(screen.getByLabelText('引き継ぎ先の電話番号')).toHaveAttribute('type', 'tel');
  });

  it('shows the first greeting お電話ありがとうございます。株式会社星砂ラボです。', () => {
    renderForm();

    expect(screen.getByText('最初の案内')).toBeTruthy();
    expectVisibleText('お電話ありがとうございます。株式会社星砂ラボです。');
  });

  it('shows the recording consent question 通話内容を録音してもよろしいでしょうか。', () => {
    renderForm();

    expect(screen.getByText('録音の同意')).toBeTruthy();
    expectVisibleText('通話内容を録音してもよろしいでしょうか。');
  });

  it('shows the transcript consent question 通話内容を文字にして対応に利用してもよろしいでしょうか。', () => {
    renderForm();

    expect(screen.getByText('文字起こしの同意')).toBeTruthy();
    expectVisibleText('通話内容を文字にして対応に利用してもよろしいでしょうか。');
  });

  it('shows the intake prompt ご用件をお聞かせください。', () => {
    renderForm();

    expect(screen.getByText('用件の聞き取り')).toBeTruthy();
    expectVisibleText('ご用件をお聞かせください。');
  });

  it('does not show the fixed handoff sentence on the phone settings screen', () => {
    renderForm();

    expect(visibleText()).not.toContain('担当者からご連絡します。お電話番号をお聞かせください。');
  });

  it('does not show retention period settings on the phone settings screen', () => {
    renderForm();

    expect(visibleText()).not.toContain('保存期間');
    expect(screen.queryByLabelText('録音')).toBeNull();
    expect(screen.queryByLabelText('文字起こしと問い合わせ')).toBeNull();
  });

  it('calls onSave once when 保存 is pressed', () => {
    const onSave = vi.fn();
    renderForm({ onSave });

    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
