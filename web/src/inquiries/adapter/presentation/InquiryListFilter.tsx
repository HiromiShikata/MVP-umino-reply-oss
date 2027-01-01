import { Link } from 'react-router';
import { ChevronDown, Search } from '@/shared/presentation/LucideIcons';
import type { InquiryStaffStatus } from '../../../../../src/contract/v1/dto';
import { formatInquiryListSearch, type parseInquiryListSearch } from '../../domain/InquiryListSearch';

type InquiryListState = ReturnType<typeof parseInquiryListSearch>;

type Props = {
  readonly state: InquiryListState;
  readonly counts: Readonly<Record<InquiryStaffStatus, number>>;
  readonly onChange: (next: InquiryListState) => void;
};

export const InquiryListFilter = ({ state, counts, onChange }: Props) => {
  const tabs = [
    ['all', 'すべて', Object.values(counts).reduce((sum, count) => sum + count, 0)],
    ['todo', '要対応', counts.todo],
    ['handoff', '引き継ぎ中', counts.handoff],
    ['done', '対応済み', counts.done],
    ['answered', '回答済み', counts.answered],
  ] as const;
  return (
    <>
      <nav className="flex border-b border-line">
        {tabs.map(([key, label, count]) => (
          <Link
            key={key}
            aria-current={state.status === key ? 'page' : undefined}
            className={`-mb-px flex flex-1 flex-col items-center justify-center whitespace-nowrap border-b-[3px] px-0.5 pt-2 pb-3 text-[13px] leading-snug sm:text-[15px] ${
              state.status === key ? 'border-primary font-bold text-text' : 'border-transparent text-muted'
            }`}
            to={formatInquiryListSearch({ ...state, status: key, page: 1 })}
          >
            <span>{label}</span>
            <b className="text-lg sm:text-xl">{count}</b>
          </Link>
        ))}
      </nav>
      <div className="flex gap-3">
        <label className="flex min-h-12 flex-1 items-center gap-2.5 rounded-lg border border-line bg-surface px-3.5 text-base">
          <Search aria-hidden="true" className="size-5 shrink-0 text-muted" />
          <span className="sr-only">質問を検索</span>
          <input
            type="search"
            className="min-w-0 flex-1 bg-transparent placeholder:text-muted focus-visible:outline-none"
            placeholder="質問を検索"
            value={state.query}
            onChange={(event) => onChange({ ...state, query: event.target.value, page: 1 })}
          />
        </label>
        <label className="relative flex min-h-12 shrink-0 items-center rounded-lg border border-line bg-surface">
          <span className="sr-only">受け方</span>
          <select
            className="h-full cursor-pointer appearance-none bg-transparent py-0 pr-9 pl-3.5 text-base"
            value={state.channel}
            onChange={(event) => onChange({ ...state, channel: event.target.value as typeof state.channel, page: 1 })}
          >
            <option value="all">受け方</option>
            <option value="web">Web</option>
            <option value="phone">電話</option>
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 size-4 text-muted" />
        </label>
      </div>
    </>
  );
};
