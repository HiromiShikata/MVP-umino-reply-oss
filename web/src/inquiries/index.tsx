import { useSearchParams } from 'react-router';
import { PageHeader } from '../components/ui/PageHeader';
import { useCurrentSession } from '../shell/adapter/repository/useCurrentSession';
import { InquiryList } from './adapter/presentation/InquiryList';
import { InquiryListFilter } from './adapter/presentation/InquiryListFilter';
import { InquiryListPagination } from './adapter/presentation/InquiryListPagination';
import { useInquiryList } from './adapter/repository/useInquiryList';
import { formatInquiryListSearch, inquiryListOffset, parseInquiryListSearch } from './domain/InquiryListSearch';

const pageLimit = 20;

export const InquiryListPage = () => {
  const session = useCurrentSession();
  const [params, setParams] = useSearchParams();
  const state = parseInquiryListSearch(`?${params}`);
  const tenant = session.kind === 'signedIn' ? session.user.tenantId : null;
  const search = formatInquiryListSearch(state);
  const requestParams = new URLSearchParams(search);
  requestParams.set('limit', String(pageLimit));
  requestParams.set('offset', String(inquiryListOffset(state.page)));
  const list = useInquiryList(tenant, `?${requestParams.toString()}`);
  const update = (next: typeof state) => setParams(formatInquiryListSearch(next));
  if (session.kind !== 'signedIn') return null;
  const counts = list.data?.statusCounts ?? { todo: 0, handoff: 0, done: 0, answered: 0 };
  const total = list.data?.total ?? 0;
  const filtered = state.status !== 'all' || state.channel !== 'all' || state.query !== '';
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="問い合わせ" />
      <InquiryListFilter state={state} counts={counts} onChange={update} />
      <InquiryList
        loading={list.loading}
        error={list.error}
        inquiries={list.data?.inquiries ?? []}
        filtered={filtered}
        onReload={list.reload}
      />
      {total > pageLimit ? (
        <InquiryListPagination
          page={state.page}
          hasNextPage={inquiryListOffset(state.page) + pageLimit < total}
          onChange={(page) => update({ ...state, page })}
        />
      ) : null}
    </div>
  );
};
