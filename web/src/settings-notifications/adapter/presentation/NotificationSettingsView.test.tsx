import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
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
        testResult={null}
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
        testResult={null}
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
        testResult={null}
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

  it('shows the test result only on the matching destination row', () => {
    const { rerender } = render(
      <NotificationSettingsView
        destinations={destinations}
        deliveries={[]}
        webhookRegistrationAvailable
        onCreate={vi.fn()}
        onTest={vi.fn()}
        onStateChange={vi.fn()}
        errorMessage={null}
        testResult={{ destinationId: 'destination-1', delivered: false, failure: 'mail_error' }}
      />,
    );

    const emailRow = screen.getByText('営業メール').closest('li') as HTMLElement;
    const slackRow = screen.getByText('営業Slack').closest('li') as HTMLElement;
    expect(emailRow).toHaveTextContent('試し送りに失敗しました');
    expect(emailRow).toHaveTextContent('mail_error');
    expect(slackRow).not.toHaveTextContent('試し送りに成功しました');
    expect(slackRow).not.toHaveTextContent('試し送りに失敗しました');

    rerender(
      <NotificationSettingsView
        destinations={destinations}
        deliveries={[]}
        webhookRegistrationAvailable
        onCreate={vi.fn()}
        onTest={vi.fn()}
        onStateChange={vi.fn()}
        errorMessage={null}
        testResult={{ destinationId: 'destination-2', delivered: true, failure: null }}
      />,
    );

    const successfulSlackRow = screen.getByText('営業Slack').closest('li') as HTMLElement;
    const unchangedEmailRow = screen.getByText('営業メール').closest('li') as HTMLElement;
    expect(successfulSlackRow).toHaveTextContent('試し送りに成功しました');
    expect(unchangedEmailRow).not.toHaveTextContent('試し送りに成功しました');
    expect(unchangedEmailRow).not.toHaveTextContent('試し送りに失敗しました');
  });

  it('shows delivery time in Tokyo, links to the call and renders every delivery state', () => {
    render(
      <MemoryRouter>
        <NotificationSettingsView
          destinations={destinations}
          deliveries={[
            {
              id: 'delivery-pending',
              callId: 'call-pending',
              destinationId: 'destination-1',
              destinationName: '営業メール',
              destinationKind: 'email',
              state: 'pending',
              attemptCount: 0,
              failure: null,
              callStartedAt: '2026-12-28T00:05:00.000Z',
              updatedAt: '2026-12-28T00:05:00.000Z',
            },
            {
              id: 'delivery-delivered',
              callId: 'call-delivered',
              destinationId: 'destination-1',
              destinationName: '営業メール',
              destinationKind: 'email',
              state: 'delivered',
              attemptCount: 1,
              failure: null,
              callStartedAt: '2026-12-28T01:06:00.000Z',
              updatedAt: '2026-12-28T01:06:00.000Z',
            },
            {
              id: 'delivery-failed',
              callId: 'call-failed',
              destinationId: 'destination-1',
              destinationName: '営業メール',
              destinationKind: 'email',
              state: 'failed',
              attemptCount: 2,
              failure: 'mail_error',
              callStartedAt: '2026-12-28T02:07:00.000Z',
              updatedAt: '2026-12-28T02:07:00.000Z',
            },
          ]}
          webhookRegistrationAvailable
          onCreate={vi.fn()}
          onTest={vi.fn()}
          onStateChange={vi.fn()}
          errorMessage={null}
          testResult={null}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /2026-12-28 09:05/ })).toHaveAttribute('href', '/calls/call-pending');
    expect(screen.getByRole('link', { name: /2026-12-28 10:06/ })).toHaveAttribute('href', '/calls/call-delivered');
    expect(screen.getByRole('link', { name: /2026-12-28 11:07/ })).toHaveAttribute('href', '/calls/call-failed');
    expect(screen.getByText('送信待ち')).toBeTruthy();
    expect(screen.getByText('送信済み')).toBeTruthy();
    expect(screen.getByText('失敗')).toBeTruthy();
  });

  it('shows stopped state and the kind label for every destination', () => {
    render(
      <NotificationSettingsView
        destinations={[
          ...destinations,
          {
            id: 'destination-3',
            kind: 'teams' as const,
            name: '営業Teams',
            emailAddress: null,
            webhookUrlTail: 'ams',
            state: 'active' as const,
            createdAt: '2026-12-28T00:00:00.000Z',
          },
          {
            id: 'destination-4',
            kind: 'google_chat' as const,
            name: '営業Chat',
            emailAddress: null,
            webhookUrlTail: 'hat',
            state: 'active' as const,
            createdAt: '2026-12-28T00:00:00.000Z',
          },
        ]}
        deliveries={[]}
        webhookRegistrationAvailable
        onCreate={vi.fn()}
        onTest={vi.fn()}
        onStateChange={vi.fn()}
        errorMessage={null}
        testResult={null}
      />,
    );

    expect(within(screen.getByText('営業メール').closest('li') as HTMLElement).getByText('メール')).toBeTruthy();
    expect(within(screen.getByText('営業Slack').closest('li') as HTMLElement).getByText('Slack')).toBeTruthy();
    expect(
      within(screen.getByText('営業Teams').closest('li') as HTMLElement).getByText('Microsoft Teams'),
    ).toBeTruthy();
    expect(within(screen.getByText('営業Chat').closest('li') as HTMLElement).getByText('Google Chat')).toBeTruthy();
    const stoppedRow = screen.getByText('営業Slack').closest('li') as HTMLElement;
    expect(stoppedRow).toHaveTextContent('停止中');
  });
});
