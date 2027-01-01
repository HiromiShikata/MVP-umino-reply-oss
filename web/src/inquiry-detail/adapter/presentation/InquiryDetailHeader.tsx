import { Link } from 'react-router';
import { ChevronLeft, Globe, Phone } from '@/shared/presentation/LucideIcons';
import type { InquirySummary } from '../../../../../src/contract/v1/dto';
import { InquiryStatusPill } from '../../../inquiries/adapter/presentation/InquiryStatusPill';
import { formatInquiryTime, inquiryRequesterLabel } from '../../../inquiries/domain/InquiryDisplay';

export const InquiryDetailHeader = ({ inquiry }: { readonly inquiry: InquirySummary }) => (
  <div className="flex flex-col gap-2">
    <Link className="inline-flex items-center gap-1 self-start text-muted" to="/inquiries">
      <ChevronLeft aria-hidden="true" className="size-4" />
      問い合わせ
    </Link>
    <h1 className="text-2xl font-bold break-words">{inquiry.question || '質問なし'}</h1>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-muted">
      <InquiryStatusPill status={inquiry.status} />
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {inquiry.channel === 'web' ? (
          <Globe aria-hidden="true" className="size-4" />
        ) : (
          <Phone aria-hidden="true" className="size-4" />
        )}
        {inquiryRequesterLabel(inquiry.channel)}
      </span>
      <span className="whitespace-nowrap">{formatInquiryTime(inquiry.createdAt)}</span>
    </div>
  </div>
);
