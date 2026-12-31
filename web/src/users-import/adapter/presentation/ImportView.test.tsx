import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ImportView, type ImportViewProps } from './ImportView';

const baseProps: ImportViewProps = {
  fileName: 'users.csv',
  checking: false,
  failedMessage: null,
  rows: [
    {
      lineNumber: 2,
      result: 'registered',
      email: 'registered@example.com',
      displayName: '登録済み利用者',
      roleName: '担当者',
      organizationNames: ['本社'],
      errors: [],
    },
    {
      lineNumber: 3,
      result: 'invalid',
      email: '',
      displayName: 'メールなし',
      roleName: '担当者',
      organizationNames: [],
      errors: ['メールアドレスなし'],
    },
  ] as unknown as ImportViewProps['rows'],
  validCount: 0,
  invalidCount: 1,
  appliedCount: 0,
  applying: false,
  history: [],
  templateHref: '/users-template.csv',
  backHref: '/users',
  onFile: vi.fn(),
  onApply: vi.fn(),
};

describe('ImportView', () => {
  it('disables apply after a successful apply', () => {
    render(<ImportView {...baseProps} validCount={3} invalidCount={0} appliedCount={3} />);
    expect((screen.getByRole('button', { name: '3件を登録' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps all results and reasons visible after an apply with wrong rows', () => {
    render(<ImportView {...baseProps} />);
    expect(screen.getByText('利用者のアップロード')).toBeTruthy();
    expect(screen.getByText('読み込み結果')).toBeTruthy();
    expect(screen.getByText('登録済み利用者')).toBeTruthy();
    expect(screen.getAllByText('メールアドレスなし').length).toBeGreaterThan(0);
    expect(screen.getAllByText('登録済み').length).toBeGreaterThan(0);
    expect((screen.getByText('0件を登録') as HTMLButtonElement).disabled).toBe(true);
  });
});
