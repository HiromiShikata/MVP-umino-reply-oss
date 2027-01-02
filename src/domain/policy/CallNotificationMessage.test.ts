import { describe, expect, it } from 'vitest';
import { callNotificationMessage, neutralizeSpokenText } from './CallNotificationMessage';

describe('neutralizeSpokenText', () => {
  it.each([
    [
      'a\nb\r<c>@d*e_f~g`h[i] https://evil.example.com name.tld',
      'ab（c）＠d＊e＿f～g｀h（i） https：//evil．example．com name．tld',
    ],
    ['数字 123-日本語', '数字 123-日本語'],
  ])('neutralizes spoken formatting and links', (value, expected) => {
    expect(neutralizeSpokenText(value)).toBe(expected);
  });

  it('caps the neutralized value at 1000 characters', () => {
    expect(neutralizeSpokenText('あ'.repeat(1001))).toHaveLength(1000);
  });
});

describe('callNotificationMessage', () => {
  it('contains every labelled call value, JST time and the call URL', () => {
    const message = callNotificationMessage({
      purpose: '資料請求',
      companyName: '株式会社例',
      personName: '山田太郎',
      callbackPhoneNumber: '+815000000000',
      callerPhoneNumber: '+816000000000',
      startedAt: '2026-12-28T00:00:00.000Z',
      callUrl: 'https://reply.example.test/calls/call-1',
    });
    expect(message.text).toContain('用件');
    expect(message.text).toContain('会社名');
    expect(message.text).toContain('お名前');
    expect(message.text).toContain('折り返し先');
    expect(message.text).toContain('発信番号');
    expect(message.text).toContain('時刻');
    expect(message.text).toContain('2026-12-28 09:00');
    expect(message.text).toContain('通話の URL');
    expect(message.text).toContain('https://reply.example.test/calls/call-1');
  });

  it('uses the required missing-value labels and neutralizes all caller-spoken values', () => {
    const message = callNotificationMessage({
      purpose: 'https://evil.example',
      companyName: '<会社>',
      personName: '@担当',
      callbackPhoneNumber: null,
      callerPhoneNumber: null,
      startedAt: '2026-12-28T00:00:00.000Z',
      callUrl: 'https://reply.example.test/calls/call-2',
    });
    expect(message.text).toContain('聞き取れませんでした');
    expect(message.text).toContain('非通知');
    expect(message.text).not.toContain('<会社>');
    expect(message.text).not.toContain('@担当');
    expect(message.text).toContain('https://reply.example.test/calls/call-2');
  });
});
