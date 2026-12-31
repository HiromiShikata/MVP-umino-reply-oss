import '@testing-library/jest-dom/vitest';

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { BotSettingsDto } from '../../../../../src/contract/v1/dto';
import { BotSettingsForm } from './BotSettingsForm';

const draft: BotSettingsDto = {
  botName: 'Stellar Dune Reply',
  companyName: '株式会社星砂ラボ',
  iconDataUrl: null,
  accentColor: '#2F5E9E',
  firstGreeting: 'ご用件をお聞かせください。',
};

const renderForm = (overrides: Partial<Parameters<typeof BotSettingsForm>[0]> = {}) =>
  render(
    <BotSettingsForm
      draft={draft}
      onDraftChange={vi.fn()}
      iconError={null}
      onIconSelected={vi.fn()}
      saving={false}
      message={null}
      onSave={vi.fn()}
      {...overrides}
    />,
  );

describe('BotSettingsForm criteria (design 09-settings-bot)', () => {
  it('shows the ボットの名前, 会社名 and 最初の案内 fields with their current values', () => {
    renderForm();

    expect(screen.getByLabelText('ボットの名前')).toHaveValue('Stellar Dune Reply');
    expect(screen.getByLabelText('会社名')).toHaveValue('株式会社星砂ラボ');
    expect(screen.getByLabelText('最初の案内')).toHaveValue('ご用件をお聞かせください。');
  });

  it('shows the アイコン field with a 画像をアップロード button', () => {
    renderForm();

    expect(screen.getByText('アイコン')).toBeTruthy();
    expect(screen.getByText('画像をアップロード')).toBeTruthy();
  });

  it('writes the accepted icon types and 140 KB limit on the settings screen', () => {
    renderForm();

    expect(screen.getByText(/PNG.*JPEG.*WebP/)).toBeTruthy();
    expect(screen.getByText(/140\s*KB/)).toBeTruthy();
  });

  it('shows the saved bot colour #2F5E9E in the 色 field', () => {
    renderForm();

    expect(screen.getByText('色')).toBeTruthy();
    expect(screen.getByLabelText('色の値')).toHaveValue('#2F5E9E');
  });

  it('previews the chat window with the company name and the first greeting', () => {
    renderForm();

    const preview = screen.getByRole('region', { name: '窓の見本' });
    expect(within(preview).getByText('株式会社星砂ラボ')).toBeTruthy();
    expect(within(preview).getByText('ご用件をお聞かせください。')).toBeTruthy();
  });

  it('shows the 保存 button', () => {
    renderForm();

    expect(screen.getByRole('button', { name: '保存' })).toBeTruthy();
  });

  it('calls onSave once when 保存 is pressed', () => {
    const onSave = vi.fn();
    renderForm({ onSave });

    fireEvent.click(screen.getByRole('button', { name: '保存' }));

    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('passes the edited ボットの名前 to onDraftChange', () => {
    const onDraftChange = vi.fn();
    renderForm({ onDraftChange });

    fireEvent.change(screen.getByLabelText('ボットの名前'), { target: { value: '窓口' } });

    expect(onDraftChange).toHaveBeenCalledWith({ ...draft, botName: '窓口' });
  });
});
