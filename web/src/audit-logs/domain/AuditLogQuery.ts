export interface AuditLogQuery {
  readonly from: string | null;
  readonly to: string | null;
  readonly actorUserId: string | null;
  readonly action: string | null;
  readonly limit: number;
  readonly offset: number;
}
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (value: string | null): string | null => {
  if (value === null || !datePattern.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10) === value ? value : null;
};
export const parseAuditLogQuery = (search: string): AuditLogQuery => {
  const params = new URLSearchParams(search);
  const number = (key: string, fallback: number) =>
    Number.isFinite(Number(params.get(key))) && params.get(key) !== null ? Number(params.get(key)) : fallback;
  return {
    from: validDate(params.get('from')),
    to: validDate(params.get('to')),
    actorUserId: params.get('actorUserId') || null,
    action: params.get('action') || null,
    limit: Math.min(100, Math.max(1, Math.trunc(number('limit', 50)))),
    offset: Math.max(0, Math.trunc(number('offset', 0))),
  };
};
export const formatAuditLogQuery = (query: AuditLogQuery): string => {
  const params = new URLSearchParams();
  if (query.from !== null) params.set('from', query.from);
  if (query.to !== null) params.set('to', query.to);
  if (query.actorUserId !== null) params.set('actorUserId', query.actorUserId);
  if (query.action !== null) params.set('action', query.action);
  if (query.limit !== 50) params.set('limit', String(query.limit));
  if (query.offset !== 0) params.set('offset', String(query.offset));
  const result = params.toString();
  return result === '' ? '' : `?${result}`;
};
