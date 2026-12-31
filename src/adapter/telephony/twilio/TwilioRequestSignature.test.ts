import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { computeTwilioSignature, verifyTwilioSignature } from './TwilioRequestSignature';

describe('Twilio request signature', () => {
  it('matches the independent HMAC-SHA1 formula', async () => {
    const input = {
      url: 'https://example.test/twilio',
      params: { Z: 'last', A: 'first value', M: 'middle' } as Record<string, string>,
      authToken: 'secret',
    };
    const canonical =
      input.url +
      Object.keys(input.params)
        .sort()
        .map((key) => key + input.params[key])
        .join('');
    const expected = createHmac('sha1', input.authToken).update(canonical).digest('base64');
    expect(await computeTwilioSignature(input)).toBe(expected);
    expect(await verifyTwilioSignature({ ...input, signature: expected })).toBe(true);
  });

  it.each([
    ['missing', null],
    ['wrong', 'not-the-signature'],
  ])('rejects %s signatures', async (_name, signature) => {
    await expect(
      verifyTwilioSignature({ url: 'https://example.test', params: {}, signature, authToken: 'secret' }),
    ).resolves.toBe(false);
  });
});
