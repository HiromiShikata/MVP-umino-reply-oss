import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft, CircleAlert, CircleCheck, Download, Upload } from '@/shared/presentation/LucideIcons';
import type { DirectoryImportResponse, DirectoryImportSummary } from '../../../../../src/contract/v1/dto';
import { parseOrganizationCsv } from '../../../../../src/domain/usecase/organization-import/OrganizationImportCsv';
import { Button } from '../../../components/ui/Button';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ScreenState } from '../../../shared/presentation/ScreenState';
import { importStatusLabel } from '../../domain/ImportRowErrorLabel';

const TEMPLATE = `data:text/csv;charset=utf-8,${encodeURIComponent('\uFEFF組織名,上位の組織\n')}`;

export const OrganizationImportManagement = ({
  history,
  result,
  message,
  onSubmit,
  status = 500,
}: {
  readonly history: readonly DirectoryImportSummary[];
  readonly result: DirectoryImportResponse | null;
  readonly message: string | null;
  readonly onSubmit: (csv: string, action: 'validate' | 'apply') => Promise<void>;
  readonly status?: number;
}) => {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState('');
  const read = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((text) => {
      setCsv(text);
      return onSubmit(text, 'validate');
    });
  };
  const rows = result ? parseOrganizationCsv(csv) : [];
  const registeredRows = result?.registeredRows ?? [];
  const registrable =
    result && result.status === 'validated' && result.errors.length === 0 ? result.rowCount - registeredRows.length : 0;
  const outcome = (index: number) => {
    const reasons = result?.errors.filter((error) => error.row === index + 2).map((error) => error.reason) ?? [];
    if (reasons.length > 0)
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-[#FDECEA] px-2 py-1 text-sm font-bold text-danger-fg">
          <CircleAlert className="size-4 shrink-0" />
          {reasons.join(' ')}
        </span>
      );
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#E7F4EA] px-2 py-1 text-sm font-bold text-[#1F6B36]">
        <CircleCheck className="size-4" />
        {result?.status === 'applied' || registeredRows.includes(index + 2) ? '登録済み' : '登録可能'}
      </span>
    );
  };
  return (
    <div className="space-y-4">
      <button type="button" className="flex items-center gap-1 text-muted" onClick={() => navigate('/organizations')}>
        <ChevronLeft className="size-4" />
        組織
      </button>
      <PageHeader title="組織のアップロード" />
      <section
        aria-label="CSV"
        className="rounded-xl border-2 border-dashed border-line p-6 text-center"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          read(event.dataTransfer.files[0]);
        }}
      >
        <Upload className="mx-auto mb-2 size-7 text-muted" />
        <h2 className="mb-3 font-bold">CSV をここに置く</h2>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          aria-label="CSV ファイル"
          className="hidden"
          onChange={(event) => {
            read(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <div className="flex justify-center gap-3">
          <Button variant="outline" onClick={() => input.current?.click()}>
            ファイルを選ぶ
          </Button>
          <Button variant="outline" asChild>
            <a href={TEMPLATE} download="organizations.csv">
              <Download className="size-4" />
              ひな形
            </a>
          </Button>
        </div>
      </section>
      {message ? (
        <ScreenState
          kind="failure"
          failure={{ status, message }}
          onReload={() => window.location.reload()}
          onBack={() => window.history.back()}
        />
      ) : null}
      {result ? (
        <>
          <h2 className="font-bold">
            読み込み結果 <span className="text-muted">{result.rowCount}件</span>
          </h2>
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface md:hidden">
            {rows.map((row, index) => (
              <li key={`${index}-${row.name}`} className="space-y-2 p-3">
                <p className="font-bold">{row.name || '—'}</p>
                <p className="flex justify-between gap-3">
                  <span className="text-muted">上位の組織</span>
                  <span>{row.parent ?? '—'}</span>
                </p>
                <p className="flex justify-between gap-3">
                  <span className="text-muted">結果</span>
                  {outcome(index)}
                </p>
              </li>
            ))}
          </ul>
          <table className="hidden w-full rounded-xl border border-line bg-surface text-left md:table">
            <thead>
              <tr className="border-b border-line text-[15px] text-muted">
                <th className="p-3">組織名</th>
                <th className="p-3">上位の組織</th>
                <th className="p-3">結果</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={`${index}-${row.name}`} className="border-b border-line">
                  <td className="p-3 font-bold">{row.name || '—'}</td>
                  <td className="p-3">{row.parent ?? '—'}</td>
                  <td className="p-3">{outcome(index)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => navigate('/organizations')}>
              キャンセル
            </Button>
            <Button disabled={registrable === 0} onClick={() => void onSubmit(csv, 'apply')}>
              {registrable}件を登録
            </Button>
          </div>
        </>
      ) : null}
      {history.length > 0 ? (
        <section className="rounded-xl border border-line bg-surface p-4">
          <h2 className="mb-3 font-bold">読み込み履歴</h2>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-line">
                <th className="p-2">状態</th>
                <th className="p-2">行数</th>
                <th className="p-2">エラー</th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr key={item.importId} className="border-b border-line">
                  <td className="p-2">{importStatusLabel(item.status)}</td>
                  <td className="p-2">{item.rowCount}</td>
                  <td className="p-2">{item.errorCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
};
