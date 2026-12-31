import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Inbox, LoaderCircle, LockKeyhole, Search, WifiOff } from '@/shared/presentation/LucideIcons';
import { type ScreenFailure, ScreenState } from './ScreenState';

const cases = [
  {
    name: 'loading',
    props: { kind: 'loading' as const },
    title: '読み込み中',
    action: undefined,
    icon: LoaderCircle,
  },
  {
    name: 'empty with an action',
    props: {
      kind: 'empty' as const,
      title: '招待中の利用者はいません',
      icon: Inbox,
      action: <button type="button">招待</button>,
    },
    title: '招待中の利用者はいません',
    action: '招待',
    icon: Inbox,
  },
  {
    name: 'forbidden',
    props: {
      kind: 'failure' as const,
      failure: { status: 403, message: '権限エラー' } satisfies ScreenFailure,
      onReload: vi.fn(),
      onBack: vi.fn(),
    },
    title: '権限がありません',
    action: '戻る',
    icon: LockKeyhole,
  },
  {
    name: 'not found',
    props: {
      kind: 'failure' as const,
      failure: { status: 404, message: '見つかりません' } satisfies ScreenFailure,
      onReload: vi.fn(),
      onBack: vi.fn(),
    },
    title: 'ページが見つかりません',
    action: '問い合わせへ',
    icon: Search,
  },
  {
    name: 'communication failure',
    props: {
      kind: 'failure' as const,
      failure: { status: 500, message: '通信に失敗しました' } satisfies ScreenFailure,
      onReload: vi.fn(),
      onBack: vi.fn(),
    },
    title: '通信に失敗しました',
    action: '再読み込み',
    icon: WifiOff,
  },
] satisfies readonly {
  readonly name: string;
  readonly props: Parameters<typeof ScreenState>[0];
  readonly title: string;
  readonly action: string | undefined;
  readonly icon: ComponentType;
}[];

describe('ScreenState', () => {
  it.each(cases)('renders the designed $name state with an icon and text', (testCase) => {
    const { container } = render(<ScreenState {...testCase.props} />);

    expect(screen.getByText(testCase.title)).toBeTruthy();
    expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    if (testCase.action !== undefined) {
      expect(screen.getByText(testCase.action)).toBeTruthy();
    }
    if (testCase.props.kind === 'failure') {
      expect(screen.getByRole('alert')).toBeTruthy();
    }
    if (testCase.props.kind === 'loading') {
      expect(screen.getByRole('status')).toBeTruthy();
    }
  });

  it('invokes each designed action', () => {
    const onInvite = vi.fn();
    const onBack = vi.fn();
    const onReload = vi.fn();
    const { rerender } = render(
      <ScreenState
        kind="empty"
        title="招待中の利用者はいません"
        icon={Inbox}
        action={
          <button type="button" onClick={onInvite}>
            招待
          </button>
        }
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '招待' }));
    expect(onInvite).toHaveBeenCalledOnce();

    rerender(
      <ScreenState
        kind="failure"
        failure={{ status: 403, message: '権限エラー' }}
        onBack={onBack}
        onReload={onReload}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '戻る' }));
    expect(onBack).toHaveBeenCalledOnce();

    rerender(
      <ScreenState
        kind="failure"
        failure={{ status: 500, message: '通信エラー' }}
        onBack={onBack}
        onReload={onReload}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '再読み込み' }));
    expect(onReload).toHaveBeenCalledOnce();
  });

  it('links a missing page to inquiries', () => {
    render(
      <ScreenState
        kind="failure"
        failure={{ status: 404, message: '見つかりません' }}
        onBack={vi.fn()}
        onReload={vi.fn()}
      />,
    );

    expect(screen.getByRole('link', { name: '問い合わせへ' })).toHaveAttribute('href', '/inquiries');
  });
});
