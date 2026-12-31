import { ArrowLeft, Check, Download, TriangleAlert, Upload, Users } from '@/shared/presentation/LucideIcons';
import type { DirectoryImportRowResponse, DirectoryImportSummary } from '../../../../../src/contract/v1/dto';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ScreenState } from '../../../shared/presentation/ScreenState';
import { formatJapanTime } from '../../../users/adapter/presentation/format';

export type ImportViewProps = {
  readonly fileName: string;
  readonly checking: boolean;
  readonly failedMessage: string | null;
  readonly rows: readonly DirectoryImportRowResponse[] | null;
  readonly validCount: number;
  readonly invalidCount: number;
  readonly appliedCount: number | null;
  readonly applying: boolean;
  readonly history: readonly DirectoryImportSummary[];
  readonly templateHref: string;
  readonly backHref: string;
  readonly onFile: (file: File | undefined) => void;
  readonly onApply: () => void;
};

export const ImportView = (props: ImportViewProps) => (
  <div className="flex w-full max-w-[1040px] flex-col gap-4 sm:gap-6">
    <div className="flex flex-col gap-2">
      <a href={props.backHref} className="inline-flex items-center gap-1 text-[15px] text-primary">
        <ArrowLeft aria-hidden="true" className="size-4" />
        利用者
      </a>
      <PageHeader title="利用者のアップロード" />
    </div>
    <section className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-line bg-surface px-6 py-10 text-center text-muted">
      <Upload aria-hidden="true" className="size-9" />
      <h2 className="text-lg font-bold text-text">CSV をここに置く</h2>
      <div className="flex flex-wrap justify-center gap-3">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-line bg-surface px-5 text-[15px] font-medium">
          ファイルを選ぶ
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            aria-label="CSV ファイル"
            onChange={(event) => props.onFile(event.target.files?.[0])}
          />
        </label>
        <a
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-surface px-5 text-[15px] font-medium"
          href={props.templateHref}
          download="users-template.csv"
        >
          <Download aria-hidden="true" className="size-4" />
          ひな形
        </a>
      </div>
      {props.fileName === '' ? null : <p className="text-[15px] text-text">{props.fileName}</p>}
    </section>
    {props.checking ? <p role="status">確かめています。</p> : null}
    {props.failedMessage === null ? null : (
      <ScreenState
        kind="failure"
        failure={{ status: 500, message: props.failedMessage }}
        onReload={() => window.location.reload()}
        onBack={() => window.history.back()}
      />
    )}
    {props.rows === null ? null : (
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">
          読み込み結果 <span className="whitespace-nowrap text-muted">{props.rows.length}件</span>
        </h2>
        {props.rows.length === 0 ? (
          <EmptyState icon={<Users aria-hidden="true" />} title="読み込む行がありません" />
        ) : (
          <>
            <ul className="flex flex-col gap-3 lg:hidden">
              {props.rows.map((row) => (
                <ImportRowCard key={row.lineNumber} row={row} />
              ))}
            </ul>
            <div className="hidden overflow-hidden rounded-xl border border-line bg-surface lg:block">
              <table className="w-full border-collapse text-left text-[15px]">
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th className="px-3 py-2.5 font-bold">名前</th>
                    <th className="px-3 py-2.5 font-bold">メール</th>
                    <th className="px-3 py-2.5 font-bold">ロール</th>
                    <th className="px-3 py-2.5 font-bold">組織</th>
                    <th className="px-3 py-2.5 font-bold">結果</th>
                  </tr>
                </thead>
                <tbody>
                  {props.rows.map((row) => (
                    <tr key={row.lineNumber} className="border-b border-line last:border-b-0">
                      <td className="px-3 py-3 font-bold">{row.displayName === '' ? '—' : row.displayName}</td>
                      <td className="px-3 py-3 break-all">{row.email === '' ? '—' : row.email}</td>
                      <td className="px-3 py-3">{row.roleName === '' ? '—' : row.roleName}</td>
                      <td className="px-3 py-3">{row.organizationNames.join('、') || '—'}</td>
                      <td className="px-3 py-3">
                        <ImportResult row={row} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <a
            href={props.backHref}
            className="inline-flex min-h-11 items-center rounded-md border border-line bg-surface px-5 text-[15px] font-medium"
          >
            キャンセル
          </a>
          <Button
            disabled={props.validCount === 0 || props.invalidCount > 0 || props.applying || props.appliedCount !== null}
            onClick={props.onApply}
          >
            {props.validCount}件を登録
          </Button>
        </div>
      </section>
    )}
    {props.appliedCount === null ? null : (
      <Alert>
        <AlertDescription>{`${props.appliedCount}件を登録しました。`}</AlertDescription>
      </Alert>
    )}
    <ImportHistory history={props.history} />
  </div>
);

const ImportResult = ({ row }: { readonly row: DirectoryImportRowResponse }) =>
  row.result === 'invited' ? (
    <span className="inline-flex items-center gap-1.5 font-bold text-done-fg">
      <Check aria-hidden="true" className="size-4 shrink-0" />
      登録済み
    </span>
  ) : row.result === 'invalid' ? (
    <span className="inline-flex items-center gap-1.5 font-bold text-danger-fg">
      <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
      {row.errors.join('、')}
    </span>
  ) : row.result === 'registered' ? (
    <span className="inline-flex items-center gap-1.5 font-bold text-muted">登録済み</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 font-bold text-done-fg">
      <Check aria-hidden="true" className="size-4 shrink-0" />
      登録可能
    </span>
  );

const ImportRowCard = ({ row }: { readonly row: DirectoryImportRowResponse }) => (
  <li>
    <Card className="flex flex-col gap-1 p-4 text-[15px]">
      <span className="flex items-center gap-2 font-bold">
        <ImportResult row={row} />
      </span>
      <span className="break-all">{row.email === '' ? '—' : row.email}</span>
      <span>
        {row.displayName === '' ? '—' : row.displayName} / {row.roleName === '' ? '—' : row.roleName} /{' '}
        {row.organizationNames.join('、') || '—'}
      </span>
    </Card>
  </li>
);

export const ImportHistory = ({ history }: { readonly history: readonly DirectoryImportSummary[] }) => (
  <section className="flex flex-col gap-3">
    <h2 className="text-lg font-bold">取り込みの履歴</h2>
    {history.length === 0 ? (
      <EmptyState icon={<Users aria-hidden="true" />} title="取り込みの履歴はありません" />
    ) : (
      <ul className="flex flex-col gap-3">
        {history.map((item) => (
          <li key={item.importId}>
            <Card className="flex flex-wrap items-center justify-between gap-2 p-4 text-[15px]">
              <span>{formatJapanTime(item.createdAt)}</span>
              <span>
                {item.status === 'applied' ? '登録済み' : item.status === 'validated' ? '確認のみ' : '却下'} /{' '}
                {item.rowCount}行 / エラー {item.errorCount}件
              </span>
            </Card>
          </li>
        ))}
      </ul>
    )}
  </section>
);
