import type { ReactNode } from 'react';
import type { LucideIcon } from '@/shared/presentation/LucideIcons';
import {
  ArrowLeft,
  Inbox,
  LoaderCircle,
  LockKeyhole,
  MessageSquare,
  RotateCcw,
  Search,
  WifiOff,
} from '@/shared/presentation/LucideIcons';
import { Button } from '../../components/ui/Button';

export type ScreenFailure = { readonly status: number; readonly message: string };
export type ScreenState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'empty'; readonly title: string; readonly icon: LucideIcon; readonly action?: ReactNode }
  | {
      readonly kind: 'failure';
      readonly failure: ScreenFailure;
      readonly onReload: () => void;
      readonly onBack: () => void;
    };
const stateClassName =
  'flex min-h-44 flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-line bg-surface p-8 text-center text-muted';
export const ScreenState = (props: ScreenState) => {
  if (props.kind === 'loading')
    return (
      <div className={stateClassName} role="status">
        <LoaderCircle aria-hidden="true" className="size-10 animate-spin" />
        <p className="text-base font-bold">読み込み中</p>
      </div>
    );
  if (props.kind === 'empty') {
    const Icon = props.icon;
    return (
      <div className={stateClassName}>
        <Icon aria-hidden="true" className="size-10" />
        <p className="text-base font-bold">{props.title}</p>
        {props.action}
      </div>
    );
  }
  const failureState =
    props.failure.status === 403
      ? {
          icon: LockKeyhole,
          title: '権限がありません',
          action: (
            <Button variant="outline" onClick={props.onBack}>
              <ArrowLeft aria-hidden="true" />
              戻る
            </Button>
          ),
        }
      : props.failure.status === 404
        ? {
            icon: Search,
            title: 'ページが見つかりません',
            action: (
              <Button asChild variant="outline">
                <a href="/inquiries">
                  <MessageSquare aria-hidden="true" />
                  問い合わせへ
                </a>
              </Button>
            ),
          }
        : {
            icon: WifiOff,
            title: props.failure.message,
            action: (
              <Button variant="outline" onClick={props.onReload}>
                <RotateCcw aria-hidden="true" />
                再読み込み
              </Button>
            ),
          };
  const Icon = failureState.icon;
  return (
    <div className={stateClassName} role="alert">
      <Icon aria-hidden="true" className="size-10" />
      <p className="text-base font-bold">{failureState.title}</p>
      {failureState.action}
    </div>
  );
};
export const screenEmptyIcon = Inbox;
