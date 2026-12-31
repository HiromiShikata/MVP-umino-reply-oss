import { Link } from 'react-router';
import { Globe, MessageCircle, Phone } from '@/shared/presentation/LucideIcons';
import type { InquirySummary } from '../../../../../src/contract/v1/dto';
import { ScreenState } from '../../../shared/presentation/ScreenState';
import { formatInquiryTime, inquiryRequesterLabel } from '../../domain/InquiryDisplay';
import { InquiryStatusPill } from './InquiryStatusPill';

type Props = {
  readonly loading: boolean;
  readonly error: { readonly status: number; readonly message: string } | null;
  readonly onReload?: () => void;
  readonly inquiries: readonly InquirySummary[];
  readonly filtered: boolean;
};

export const InquiryList = ({ loading, error, inquiries, filtered, onReload }: Props) =>
  error ? (
    <ScreenState
      kind="failure"
      failure={error}
      onReload={onReload ?? (() => undefined)}
      onBack={() => window.history.back()}
    />
  ) : loading ? (
    <ScreenState kind="loading" />
  ) : inquiries.length === 0 ? (
    <ScreenState
      kind="empty"
      icon={MessageCircle}
      title={filtered ? '条件に合う問い合わせはありません' : '問い合わせはありません'}
    />
  ) : (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {inquiries.map((item) => (
        <li key={item.id}>
          <Link className="flex gap-3 px-4 py-3.5 text-text hover:bg-soft" to={`/inquiries/${item.id}`}>
            {item.channel === 'web' ? (
              <Globe aria-label="Web" role="img" className="mt-0.5 size-5 shrink-0 text-muted" />
            ) : (
              <Phone aria-label="電話" role="img" className="mt-0.5 size-5 shrink-0 text-muted" />
            )}
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="break-words font-bold leading-normal">{item.question || '質問なし'}</span>
              <span className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 text-[15px] text-muted">
                <span className="whitespace-nowrap">
                  {inquiryRequesterLabel(item.channel)} · {formatInquiryTime(item.createdAt)}
                </span>
                <InquiryStatusPill status={item.status} />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
