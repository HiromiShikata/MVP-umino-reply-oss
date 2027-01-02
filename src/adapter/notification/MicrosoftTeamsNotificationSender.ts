import type { NotificationSenderPort } from '../../domain/usecase/adapter-interface/NotificationSenderPort';
export const microsoftTeamsNotificationSender = (): NotificationSenderPort => ({
  send: async ({ url, text, fetch }) => {
    const cappedText = new TextDecoder().decode(new TextEncoder().encode(text).slice(0, 28 * 1024));
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'message',
        attachments: [
          {
            contentType: 'application/vnd.microsoft.card.adaptive',
            contentUrl: null,
            content: {
              $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
              type: 'AdaptiveCard',
              version: '1.2',
              body: [
                {
                  type: 'RichTextBlock',
                  inlines: cappedText.split('\n').map((line) => ({ type: 'TextRun', text: line })),
                },
              ],
            },
          },
        ],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`http_${response.status}`);
  },
});
