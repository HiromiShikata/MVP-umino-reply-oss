import { Link } from 'react-router';
import { ArrowLeftRight, Check, ChevronLeft, FileText, Mic, Phone, Sparkles } from '@/shared/presentation/LucideIcons';
import { CallStatusChip } from '../../../calls/adapter/presentation/CallStatusChip';
import { Card } from '../../../components/ui/Card';
import type { CallDetailViewModel } from '../../domain/callDetailViewModel';
import { RecordingPlayer } from './RecordingPlayer';

const HIDDEN_NUMBER_LABEL = '番号非表示';

export const CallDetailView = ({ view }: { readonly view: CallDetailViewModel }) => (
  <section className="flex flex-col gap-4">
    <Link className="inline-flex items-center gap-1 text-sm text-primary" to="/calls">
      <ChevronLeft aria-hidden="true" className="size-4" />
      通話
    </Link>
    <div className="flex flex-col gap-2">
      <h1 className="break-words text-xl font-bold sm:text-2xl">{view.title}</h1>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-muted">
        <CallStatusChip handoff={view.statusTone === 'handoff'} label={view.statusLabel} />
        <span className="inline-flex items-center gap-1">
          <Phone aria-hidden="true" className="size-4" />
          {HIDDEN_NUMBER_LABEL}
        </span>
        <span>{view.metaLabel}</span>
      </p>
    </div>
    {view.recording === null ? (
      <p className="rounded-xl border border-line bg-surface p-4 text-muted">録音はありません。</p>
    ) : (
      <RecordingPlayer
        src={view.recording.playUrl}
        downloadUrl={view.recording.downloadUrl}
        captionsUrl={view.recording.captionsUrl}
        durationSeconds={view.durationSeconds}
      />
    )}
    <Card className="flex flex-col gap-3 p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-[3px] text-[15px] font-bold text-amber-800">
          <ArrowLeftRight aria-hidden="true" className="size-4" />
          引き継ぎの理由
        </span>
        <span className="font-semibold">{view.handoffReasonLabel ?? 'なし'}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="font-semibold">連絡先</span>
        <span className="text-muted">{view.contactPhoneLabel}</span>
      </div>
    </Card>
    {view.receptionRows === null ? null : (
      <Card className="px-6 py-2">
        <h2 className="pt-4 pb-1 text-lg font-semibold">受付の内容</h2>
        <dl className="divide-y divide-line">
          {view.receptionRows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3 py-3">
              <dt className="font-semibold">{row.label}</dt>
              <dd className="break-words text-right">{row.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    )}
    <h2 className="text-lg font-semibold">文字起こし</h2>
    {view.transcriptEmptyState ? (
      <p className="text-muted">文字起こしはありません。</p>
    ) : (
      <ol className="flex flex-col gap-3">
        {view.transcript.map((row) => (
          <li key={row.key} className={`flex max-w-[88%] ${row.speaker === 'ai' ? 'ml-auto' : ''}`}>
            <div
              className={`flex min-w-0 flex-col gap-2.5 rounded-xl border px-3.5 py-3 leading-relaxed ${
                row.speaker === 'ai' ? 'border-primary/20 bg-primary/10' : 'border-line bg-surface'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-[15px] text-muted">
                {row.speaker === 'ai' ? (
                  <Sparkles aria-hidden="true" className="size-4" />
                ) : (
                  <Phone aria-hidden="true" className="size-4" />
                )}
                {row.speaker === 'ai' ? row.speakerLabel : HIDDEN_NUMBER_LABEL}
              </span>
              <p className="break-words">{row.text}</p>
            </div>
          </li>
        ))}
      </ol>
    )}
    <Card className="px-6 py-2">
      <ul className="divide-y divide-line">
        <li className="flex items-center justify-between gap-3 py-3">
          <span className="inline-flex items-center gap-2">
            <Mic aria-hidden="true" className="size-4" />
            録音の同意
          </span>
          <span className="inline-flex items-center gap-1 text-sm">
            {view.recordingConsentLabel === '同意あり' ? <Check aria-hidden="true" className="size-4" /> : null}
            {view.recordingConsentLabel}
          </span>
        </li>
        <li className="flex items-center justify-between gap-3 py-3">
          <span className="inline-flex items-center gap-2">
            <FileText aria-hidden="true" className="size-4" />
            文字起こしの同意
          </span>
          <span className="inline-flex items-center gap-1 text-sm">
            {view.transcriptConsentLabel === '同意あり' ? <Check aria-hidden="true" className="size-4" /> : null}
            {view.transcriptConsentLabel}
          </span>
        </li>
      </ul>
    </Card>
  </section>
);
