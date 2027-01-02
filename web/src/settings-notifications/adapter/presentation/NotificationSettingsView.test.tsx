import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NotificationSettingsView } from './NotificationSettingsView';

const destinations = [
  {
    id: 'destination-1',
    kind: 'email' as const,
    name: '営業メール',
    emailAddress: 'notice@example.com',
    webhookUrlTail: null,
    state: 'active' as const,
    createdAt: '2026-12-28T00:00:00.000Z',
  },
  {
    id: 'destination-2',
    kind: 'slack' as const,
    name: '営業Slack',
    emailAddress: null,
    webhookUrlTail: 'cret',
    state: 'stopped' as const,
    createdAt: '2026-12-28T00:00:00.000Z',
  },
];

describe('NotificationSettingsView', () => {
  it('renders the destination form, row actions and delivery states', () => {
    render(
      <NotificationSettingsView
        destinations={destinations}
        deliveries={[
          {
            id: 'delivery-1',
            callId: 'call-1',
            destinationId: 'destination-1',
            destinationName: '営業メール',
            destinationKind: 'email',
            state: 'failed',
            attemptCount: 6,
            failure: 'mail_error',
            callStartedAt: '2026-12-28T00:00:00.000Z',
            updatedAt: '2026-12-28T00:06:00.000Z',
          },
        ]}
        webhookRegistrationAvailable
        onCreate={vi.fn()}
        onTest={vi.fn()}
        onStateChange={vi.fn()}
        errorMessage={null}
      />,
    );
    expect(screen.getByLabelText('種類')).toBeTruthy();
    expect(screen.getByLabelText('名前')).toBeTruthy();
    expect(screen.getByLabelText('メールアドレス')).toBeTruthy();
    expect(screen.getByRole('button', { name: '追加' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: '試し送り' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: '停止' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '再開' })).toBeTruthy();
    expect(screen.getByText('失敗')).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
    expect(screen.getByText('mail_error')).toBeTruthy();
  });

  it('switches between email and webhook fields and calls create with the form values', () => {
    const onCreate = vi.fn();
    render(
      <NotificationSettingsView
        destinations={[]}
        deliveries={[]}
        webhookRegistrationAvailable
        onCreate={onCreate}
        onTest={vi.fn()}
        onStateChange={vi.fn()}
        errorMessage={null}
      />,
    );
    fireEvent.change(screen.getByLabelText('種類'), { target: { value: 'slack' } });
    fireEvent.change(screen.getByLabelText('名前'), { target: { value: '通知Slack' } });
    fireEvent.change(screen.getByLabelText('Webhook URL'), {
      target: { value: 'https://hooks.slack.com/services/fictional' },
    });
    fireEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(onCreate).toHaveBeenCalledWith({
      kind: 'slack',
      name: '通知Slack',
      webhookUrl: 'https://hooks.slack.com/services/fictional',
    });
  });

  it('explains unavailable encryption and invokes test and state callbacks', () => {
    const onTest = vi.fn();
    const onStateChange = vi.fn();
    render(
      <NotificationSettingsView
        destinations={destinations}
        deliveries={[]}
        webhookRegistrationAvailable={false}
        onCreate={vi.fn()}
        onTest={onTest}
        onStateChange={onStateChange}
        errorMessage="登録できません"
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('暗号鍵');
    expect(screen.getByText('登録できません')).toBeTruthy();
    const emailRow = screen.getByText('営業メール').closest('li') as HTMLElement;
    fireEvent.click(within(emailRow).getByRole('button', { name: '試し送り' }));
    fireEvent.click(within(emailRow).getByRole('button', { name: '停止' }));
    expect(onTest).toHaveBeenCalledWith('destination-1');
    expect(onStateChange).toHaveBeenCalledWith('destination-1', 'stopped');
  });
});
