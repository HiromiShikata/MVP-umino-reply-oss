import { describe, expect, it } from 'vitest';
import { isAllowedWebhookUrl } from './WebhookUrl';

describe('isAllowedWebhookUrl', () => {
  it.each([
    ['slack', 'https://hooks.slack.com/services/T000/B000/secret', true],
    ['slack', 'https://evil-hooks.slack.com/services/T000/B000/secret', false],
    ['slack', 'http://hooks.slack.com/services/T000/B000/secret', false],
    ['slack', 'https://hooks.slack.com:444/services/T000/B000/secret', false],
    ['slack', 'https://user@hooks.slack.com/services/T000/B000/secret', false],
    ['teams', 'https://flow.logic.azure.com/workflows/x', true],
    ['teams', 'https://contoso.api.powerplatform.com/hooks/x', true],
    ['teams', 'https://logic.azure.com/workflows/x', false],
    ['teams', 'https://flow.logic.azure.com.evil.example/hooks/x', false],
    ['teams', 'https://10.0.0.1/hooks/x', false],
    ['google_chat', 'https://chat.googleapis.com/v1/spaces/AAA/messages?key=x', true],
    ['google_chat', 'https://chat.googleapis.com/v1/rooms/AAA', false],
    ['google_chat', 'https://chat.google.com/v1/spaces/AAA', false],
    ['google_chat', 'https://chat.googleapis.com:444/v1/spaces/AAA', false],
  ] as const)('accepts only an official %s webhook: %s', (kind, value, expected) => {
    expect(isAllowedWebhookUrl(kind, value)).toBe(expected);
  });
});
