import { useNavigate } from 'react-router';
import { Calendar, Filter, History } from '@/shared/presentation/LucideIcons';
import type { AuditLogListResponse } from '../../../../../src/contract/v1/dto';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ScreenState } from '../../../shared/presentation/ScreenState';
import { AUDIT_ACTIONS, auditActionLabel } from '../../domain/AuditActionLabel';
import type { AuditLogQuery } from '../../domain/AuditLogQuery';

const occurredLabel = (occurredAt: string) =>
  new Date(occurredAt).toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const dayLabel = (day: string) => {
  const [, month, date] = day.split('-');
  return `${Number(month)}/${Number(date)}`;
};

const periodLabel = (from: string | null, to: string | null) =>
  from === null && to === null
    ? '開始日 〜 終了日'
    : `${from === null ? '' : dayLabel(from)}〜${to === null ? '' : dayLabel(to)}`;

const targetLabel = (log: AuditLogListResponse['auditLogs'][number]) =>
  log.action.startsWith('session.') ? '—' : (log.targetName ?? '—');

export const AuditLogList = ({
  data,
  message,
  query,
  loading = false,
  status = 500,
  onReload,
}: {
  readonly data: AuditLogListResponse | null;
  readonly message: string | null;
  readonly query: AuditLogQuery;
  readonly loading?: boolean;
  readonly status?: number;
  readonly onReload?: () => void;
}) => {
  const navigate = useNavigate();
  const update = (key: string, value: string) => {
    const next = { ...query, [key]: value || null, offset: 0 } as AuditLogQuery;
    const params = new URLSearchParams();
    for (const [name, item] of Object.entries(next))
      if (item !== null && !(name === 'limit' && item === 50) && !(name === 'offset' && item === 0))
        params.set(name, String(item));
    navigate(`/audit-logs${params.toString() ? `?${params}` : ''}`);
  };
  return (
    <div className="space-y-6">
      <PageHeader title="操作記録" />
      <div className="grid grid-cols-2 gap-3">
        <div className="flex h-12 items-center gap-2 rounded-lg border border-line bg-surface px-3">
          <Calendar className="size-4 shrink-0 text-muted" />
          <div className="relative min-w-0 flex-1 self-stretch">
            <span className="flex h-full items-center whitespace-nowrap text-muted max-sm:text-sm">
              {periodLabel(query.from, query.to)}
            </span>
            {(['from', 'to'] as const).map((key) => (
              <input
                key={key}
                type="date"
                aria-label={key === 'from' ? '開始日' : '終了日'}
                className={`absolute inset-y-0 w-1/2 cursor-pointer opacity-0 ${key === 'from' ? 'left-0' : 'right-0'}`}
                value={query[key] ?? ''}
                onClick={(e) => e.currentTarget.showPicker()}
                onChange={(e) => update(key, e.target.value)}
              />
            ))}
          </div>
        </div>
        <div className="flex h-12 items-center gap-2 rounded-lg border border-line bg-surface px-3">
          <Filter className="size-4 shrink-0 text-muted" />
          <select
            aria-label="操作"
            className="min-w-0 flex-1 bg-transparent"
            value={query.action ?? ''}
            onChange={(e) => update('action', e.target.value)}
          >
            <option value="">すべての操作</option>
            {AUDIT_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {auditActionLabel(action)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {message ? (
        <ScreenState
          kind="failure"
          failure={{ status, message }}
          onReload={onReload ?? (() => undefined)}
          onBack={() => window.history.back()}
        />
      ) : null}
      <section className="rounded-xl border border-line bg-surface">
        {data === null ? (
          message ? null : loading ? (
            <ScreenState kind="loading" />
          ) : null
        ) : data.auditLogs.length === 0 ? (
          <div className="p-6">
            <ScreenState kind="empty" icon={History} title="操作記録はありません" />
          </div>
        ) : (
          <>
            <ul className="divide-y divide-line md:hidden">
              {data.auditLogs.map((log) => (
                <li key={log.id} className="space-y-1 px-3 py-3">
                  <p className="font-bold">{auditActionLabel(log.action)}</p>
                  {targetLabel(log) === '—' ? null : <p className="break-words text-sm">{targetLabel(log)}</p>}
                  <p className="flex justify-between gap-3 text-sm text-muted">
                    <span>{occurredLabel(log.occurredAt)}</span>
                    <span>{log.actorName ?? '—'}</span>
                  </p>
                </li>
              ))}
            </ul>
            <table className="hidden w-full table-fixed text-left md:table">
              <thead>
                <tr className="border-b border-line text-[15px] text-muted">
                  <th className="w-28 p-3">日時</th>
                  <th className="w-24 p-3">実行者</th>
                  <th className="p-3">操作</th>
                  <th className="p-3">対象</th>
                </tr>
              </thead>
              <tbody>
                {data.auditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-line last:border-0">
                    <td className="p-3">{occurredLabel(log.occurredAt)}</td>
                    <td className="break-words p-3">{log.actorName ?? '—'}</td>
                    <td className="p-3 font-bold">{auditActionLabel(log.action)}</td>
                    <td className="break-words p-3">{targetLabel(log)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
      {query.offset > 0 || (data !== null && data.auditLogs.length >= query.limit) ? (
        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={query.offset === 0}
            onClick={() => update('offset', String(Math.max(0, query.offset - query.limit)))}
          >
            前へ
          </button>
          <button
            type="button"
            disabled={data === null || data.auditLogs.length < query.limit}
            onClick={() => update('offset', String(query.offset + query.limit))}
          >
            次へ
          </button>
        </div>
      ) : null}
    </div>
  );
};
