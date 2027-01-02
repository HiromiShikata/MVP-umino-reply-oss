import type { NotificationSenderPort } from '../../domain/usecase/adapter-interface/NotificationSenderPort';

const cap = (value: string) => new TextDecoder().decode(new TextEncoder().encode(value).slice(0, 32000));
export const googleChatNotificationSender = (): NotificationSenderPort => ({
  send: async ({ url, text, fetch }) => {
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: cap(text) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`http_${response.status}`);
  },
});
