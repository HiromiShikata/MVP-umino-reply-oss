export const INQUIRY_LIST_PAGE_SIZE = 20;
export type InquiryListSearchState = {
  status: 'all' | 'todo' | 'handoff' | 'done' | 'answered';
  channel: 'all' | 'web' | 'phone';
  assignee: string;
  query: string;
  page: number;
};
const statuses = new Set(['todo', 'handoff', 'done', 'answered']);
const channels = new Set(['web', 'phone']);
export const parseInquiryListSearch = (search: string): InquiryListSearchState => {
  const p = new URLSearchParams(search);
  const status = p.get('status');
  const channel = p.get('channel');
  const page = Number(p.get('page'));
  return {
    status: status && statuses.has(status) ? (status as InquiryListSearchState['status']) : 'all',
    channel: channel && channels.has(channel) ? (channel as InquiryListSearchState['channel']) : 'all',
    assignee: p.get('assignee') ?? 'all',
    query: (p.get('q') ?? '').trim(),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
};
export const formatInquiryListSearch = (state: InquiryListSearchState) => {
  const p = new URLSearchParams();
  if (state.status !== 'all') p.set('status', state.status);
  if (state.channel !== 'all') p.set('channel', state.channel);
  if (state.assignee !== 'all') p.set('assignee', state.assignee);
  if (state.query) p.set('q', state.query);
  if (state.page !== 1) p.set('page', String(state.page));
  const value = p.toString();
  return value ? `?${value}` : '';
};
export const inquiryListOffset = (page: number) => (page - 1) * INQUIRY_LIST_PAGE_SIZE;
