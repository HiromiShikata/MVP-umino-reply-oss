import { useState } from 'react';

export type NotificationDestinationDto = {
  id: string;
  kind: 'email' | 'slack' | 'teams' | 'google_chat';
  name: string;
  emailAddress: string | null;
  webhookUrlTail: string | null;
  state: 'active' | 'stopped';
  createdAt: string;
};
export type NotificationDeliveryDto = {
  id: string;
  callId: string;
  destinationId: string;
  destinationName: string;
  destinationKind: NotificationDestinationDto['kind'];
  state: 'pending' | 'delivered' | 'failed';
  attemptCount: number;
  failure: string | null;
  callStartedAt: string;
  updatedAt: string;
};
export const NotificationSettingsView = (props: {
  destinations: NotificationDestinationDto[];
  deliveries: NotificationDeliveryDto[];
  webhookRegistrationAvailable: boolean;
  errorMessage: string | null;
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
  const labels = { email: 'メールアドレス', slack: 'Webhook URL', teams: 'Webhook URL', google_chat: 'Webhook URL' };
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 rounded border border-line p-4">
        <label>
          種類
          <select
            aria-label="種類"
            value={kind}
            onChange={(event) => {
              setKind(event.target.value as NotificationDestinationDto['kind']);
              setValue('');
            }}
          >
            <option value="email">メール</option>
            <option value="slack">Slack</option>
            <option value="teams">Microsoft Teams</option>
            <option value="google_chat">Google Chat</option>
          </select>
        </label>
        <label>
          名前
          <input aria-label="名前" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          {labels[kind]}
          <input aria-label={labels[kind]} value={value} onChange={(event) => setValue(event.target.value)} />
        </label>
        <button
          type="button"
          onClick={() =>
            props.onCreate(kind === 'email' ? { kind, name, emailAddress: value } : { kind, name, webhookUrl: value })
          }
        >
          追加
        </button>
        {!props.webhookRegistrationAvailable || props.errorMessage !== null ? (
          <div role="alert">
            {!props.webhookRegistrationAvailable && <span>Webhook を登録するには暗号鍵が必要です。</span>}
            {props.errorMessage !== null && <span>{props.errorMessage}</span>}
          </div>
        ) : null}
      </div>
      <ul>
        {props.destinations.map((destination) => (
          <li key={destination.id} className="flex gap-3">
            <span>{destination.name}</span>
            <span>
              {destination.kind === 'email' ? destination.emailAddress : `****${destination.webhookUrlTail ?? ''}`}
            </span>
            <button type="button" onClick={() => props.onTest(destination.id)}>
              試し送り
            </button>
            <button
              type="button"
              onClick={() => props.onStateChange(destination.id, destination.state === 'active' ? 'stopped' : 'active')}
            >
              {destination.state === 'active' ? '停止' : '再開'}
            </button>
          </li>
        ))}
      </ul>
      <ul>
        {props.deliveries.map((delivery) => (
          <li key={delivery.id}>
            <span>{delivery.destinationName}</span>{' '}
            <span>
              {delivery.state === 'pending' ? '送信待ち' : delivery.state === 'delivered' ? '送信済み' : '失敗'}
            </span>{' '}
            <span>{delivery.attemptCount}</span> <span>{delivery.failure ?? ''}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
