import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TenantSettingsUpdateRequest } from '../../../../../src/contract/v1/dto';
import { TenantSettingsForm } from './TenantSettingsForm';

const draft: TenantSettingsUpdateRequest = {
  companyName: '株式会社星砂ラボ',
  recordingRetentionDays: 90,
  transcriptRetentionDays: 365,
};

const renderForm = (overrides: Partial<Parameters<typeof TenantSettingsForm>[0]> = {}) =>
  render(
    <TenantSettingsForm
      draft={draft}
      onDraftChange={vi.fn()}
      usageYen={0}
      limitYen={10000}
      saving={false}
      message={null}
      onSave={vi.fn()}
      {...overrides}
    />,
  );

describe('TenantSettingsForm', () => {
  it('renders the company fields with the contact email optional', () => {
    renderForm();

    expect(screen.getByLabelText('会社名')).toHaveAttribute('required');
    expect(screen.getByLabelText('会社名')).toHaveAttribute('maxLength', '100');
    expect(screen.getByLabelText('代表の連絡先メール')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('代表の連絡先メール')).not.toHaveAttribute('required');
  });

  it('renders both retention fields as selects with the specified defaults and options', () => {
    renderForm();

    const recording = screen.getByLabelText('録音');
    const transcript = screen.getByLabelText('文字起こしと問い合わせ');
    expect(recording.tagName).toBe('SELECT');
    expect(transcript.tagName).toBe('SELECT');
    expect(recording).toHaveValue('90');
    expect(transcript).toHaveValue('365');
    expect([...recording.querySelectorAll('option')].map((option) => option.value)).toEqual(['30', '90', '180', '365']);
    expect([...transcript.querySelectorAll('option')].map((option) => option.value)).toEqual([
      '90',
      '180',
      '365',
      '730',
    ]);
  });

  it('renders the AI usage card in yen with its limit and handoff message', () => {
    renderForm({ usageYen: 1234 });

    expect(screen.getByRole('heading', { name: '今月の AI 利用料' })).toBeTruthy();
    expect(screen.getByText('¥1,234')).toBeTruthy();
    expect(screen.getByText(/上限 ¥10,000/)).toBeTruthy();
    expect(screen.getByText('上限に達したら')).toBeTruthy();
    expect(screen.getByText('担当者への引き継ぎのみ')).toBeTruthy();
  });

  it('uses visible card headings without title attributes and labels the save button', () => {
    renderForm();

    expect(screen.getByRole('heading', { name: '保存期間' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '保存' })).toBeTruthy();
    expect(document.querySelectorAll('[title]')).toHaveLength(0);
  });
});
