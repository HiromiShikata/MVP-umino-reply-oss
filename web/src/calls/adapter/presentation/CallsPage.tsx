import { Link } from 'react-router';
import { FileText, Mic, MicOff, Phone } from '@/shared/presentation/LucideIcons';
import { EmptyState } from '../../../components/ui/EmptyState';
import { PageHeader } from '../../../components/ui/PageHeader';
import type { CallsListViewModel } from '../../domain/callsViewModel';
import { CallStatusChip } from './CallStatusChip';

export const CallsPage = ({ view }: { readonly view: CallsListViewModel }) => (
  <section>
    <PageHeader
      title="通話"
      actions={
        view.emptyState ? null : (
          <p className="text-sm text-muted">
            {view.countLabel} · {view.totalDurationLabel}
          </p>
        )
      }
    />
    {view.emptyState ? (
      <EmptyState icon={<Phone aria-hidden="true" />} title="通話はまだありません" />
    ) : (
      <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {view.rows.map((row) => {
          const handoff = row.status === 'handoff';
          return (
            <li key={row.inquiryId}>
              <Link className="flex items-start gap-3 p-4 hover:bg-muted/10" to={row.href}>
                <Phone aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="break-words font-semibold">{row.title}</p>
                  {row.receptionLabel === null ? null : (
                    <p className="break-words text-sm text-muted">{row.receptionLabel}</p>
                  )}
                  <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-muted">
                    <span>
                      {row.startedLabel} · {row.durationLabel}
                    </span>
                    <CallStatusChip handoff={handoff} label={row.statusLabel} />
                  </p>
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="inline-flex items-center gap-1">
                      {row.recordingLabel === '録音あり' ? (
                        <Mic aria-hidden="true" className="size-4" />
                      ) : (
                        <MicOff aria-hidden="true" className="size-4" />
                      )}
                      {row.recordingLabel}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileText aria-hidden="true" className="size-4" />
                      {row.transcriptLabel}
                    </span>
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    )}
  </section>
);
