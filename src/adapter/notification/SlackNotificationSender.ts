import type { NotificationSenderPort } from '../../domain/usecase/adapter-interface/NotificationSenderPort';

const escapeSlackText = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const slackNotificationSender = (): NotificationSenderPort => ({
  send: async ({ url, text, fetch }) => {
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: escapeSlackText(text), mrkdwn: false }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`http_${response.status}`);
  },
});
