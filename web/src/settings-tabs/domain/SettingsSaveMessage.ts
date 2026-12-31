import type { SettingsSaveState } from '../adapter/repository/useSettingsResource';

export type SettingsSaveMessage = { readonly tone: 'error' | 'success'; readonly text: string } | null;

export const settingsSaveMessage = (save: SettingsSaveState): SettingsSaveMessage => {
  if (save.kind === 'failed') {
    return { tone: 'error', text: save.message };
  }
  if (save.kind === 'saved') {
    return { tone: 'success', text: '保存しました。' };
  }
  return null;
};
