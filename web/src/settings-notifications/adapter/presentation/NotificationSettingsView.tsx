import { useState } from 'react';
import { Alert, AlertDescription } from '../../../components/ui/Alert';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import type { NotificationDeliveryDto, NotificationDestinationDto } from '../../domain/NotificationSettings';

export type { NotificationDeliveryDto, NotificationDestinationDto } from '../../domain/NotificationSettings';

type TestResult = {
  readonly destinationId: string;
  readonly delivered: boolean;
  readonly failure: string | null;
};

const FIELD_LABEL_CLASS = 'flex min-w-0 flex-col gap-2 text-[15px] font-bold text-text';
const SELECT_CLASS =
  'h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-base font-normal text-text focus-visible:outline-2 focus-visible:outline-primary';
const kindLabels: Record<NotificationDestinationDto['kind'], string> = {
  email: 'メール',
  slack: 'Slack',
  teams: 'Microsoft Teams',
  google_chat: 'Google Chat',
};
const valueLabels: Record<NotificationDestinationDto['kind'], string> = {
  email: 'メールアドレス',
  slack: 'Webhook URL',
  teams: 'Webhook URL',
  google_chat: 'Webhook URL',
};
const deliveryStateLabels: Record<NotificationDeliveryDto['state'], string> = {
  pending: '送信待ち',
  delivered: '送信済み',
  failed: '失敗',
};

const formatCallTime = (value: string) =>
  new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(value))
    .replaceAll('/', '-');

export const NotificationSettingsView = (props: {
  destinations: NotificationDestinationDto[];
  deliveries: NotificationDeliveryDto[];
  webhookRegistrationAvailable: boolean;
  errorMessage: string | null;
  testResult: TestResult | null;
  onCreate(input: {
    kind: NotificationDestinationDto['kind'];
    name: string;
    emailAddress?: string;
    webhookUrl?: string;
  }): void;
  onTest(destinationId: string): void;
  onStateChange(destinationId: string, state: 'active' | 'stopped'): void;
}) => {
  const [kind, setKind] = useState<NotificationDestinationDto['kind']>('email');
  const [name, setName] = useState('');
  const [value, setValue] = useState('');

  return (
    <div className="flex w-full max-w-[1040px] min-w-0 flex-col gap-5">
      <Card className="flex min-w-0 flex-col gap-5 p-5 sm:p-6">
        <h2 className="m-0 text-lg font-bold">通知先を追加</h2>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Label className={FIELD_LABEL_CLASS}>
            種類
            <select
              aria-label="種類"
              className={SELECT_CLASS}
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as NotificationDestinationDto['kind']);
                setValue('');
              }}
            >
              {Object.entries(kindLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Label>
          <Label className={FIELD_LABEL_CLASS}>
            名前
            <Input
              aria-label="名前"
              className="h-11 font-normal"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Label>
          <Label className="flex min-w-0 flex-col gap-2 text-[15px] font-bold text-text sm:col-span-2">
            {valueLabels[kind]}
            <Input
              aria-label={valueLabels[kind]}
              className="h-11 font-normal"
              type={kind === 'email' ? 'email' : 'url'}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </Label>
        </div>
        {!props.webhookRegistrationAvailable || props.errorMessage !== null ? (
          <Alert variant="destructive">
            <AlertDescription>
              {!props.webhookRegistrationAvailable ? <span>暗号鍵が未設定です。</span> : null}
              {props.errorMessage ? <span>{props.errorMessage}</span> : null}
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="flex justify-end">
          <Button
            type="button"
            onClick={() =>
              props.onCreate(kind === 'email' ? { kind, name, emailAddress: value } : { kind, name, webhookUrl: value })
            }
          >
            追加
          </Button>
        </div>
      </Card>

      <Card className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
        <h2 className="m-0 text-lg font-bold">通知先</h2>
        {props.destinations.length === 0 ? (
          <p className="m-0 rounded-lg border border-dashed border-line p-6 text-center text-muted">
            通知先はありません
          </p>
        ) : (
          <ul className="m-0 grid min-w-0 list-none gap-3 p-0">
            {props.destinations.map((destination) => {
              const result = props.testResult?.destinationId === destination.id ? props.testResult : null;
              return (
                <li key={destination.id} className="flex min-w-0 flex-col gap-3 rounded-lg border border-line p-4">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="break-words text-base">{destination.name}</strong>
                        <span className="rounded-full bg-soft px-2.5 py-1 text-xs font-medium text-on-soft">
                          {kindLabels[destination.kind]}
                        </span>
                        {destination.state === 'stopped' ? (
                          <span className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-muted">
                            停止中
                          </span>
                        ) : null}
                      </div>
                      <p className="m-0 mt-1 break-all text-sm text-muted">
                        {destination.kind === 'email'
                          ? destination.emailAddress
                          : `****${destination.webhookUrlTail ?? ''}`}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => props.onTest(destination.id)}>
                        試し送り
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          props.onStateChange(destination.id, destination.state === 'active' ? 'stopped' : 'active')
                        }
                      >
                        {destination.state === 'active' ? '停止' : '再開'}
                      </Button>
                    </div>
                  </div>
                  {result ? (
                    <div className={result.delivered ? 'text-sm text-text' : 'text-sm text-destructive'}>
                      {result.delivered ? '試し送りに成功しました' : '試し送りに失敗しました'}
                      {result.failure ? `（${result.failure}）` : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
        <h2 className="m-0 text-lg font-bold">送信結果</h2>
        {props.deliveries.length === 0 ? (
          <p className="m-0 rounded-lg border border-dashed border-line p-6 text-center text-muted">
            送信結果はありません
          </p>
        ) : (
          <ul className="m-0 grid min-w-0 list-none gap-3 p-0">
            {props.deliveries.map((delivery) => (
              <li
                key={delivery.id}
                className="flex min-w-0 flex-col gap-2 rounded-lg border border-line p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="break-words">{delivery.destinationName}</strong>
                    <span className="rounded-full bg-soft px-2.5 py-1 text-xs font-medium text-on-soft">
                      {kindLabels[delivery.destinationKind]}
                    </span>
                    <span className="text-sm text-muted">{deliveryStateLabels[delivery.state]}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
                    <a className="text-primary underline-offset-4 hover:underline" href={`/calls/${delivery.callId}`}>
                      {formatCallTime(delivery.callStartedAt)}
                    </a>
                    <span>
                      試行 <span>{delivery.attemptCount}</span>回
                    </span>
                    {delivery.failure ? <span>{delivery.failure}</span> : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};
