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
    { name: 'the right signature', candidate: (right: string) => right, expected: true },
    {
      name: 'a wrong signature of the same length',
      candidate: (right: string) => 'x'.repeat(right.length),
      expected: false,
    },
    { name: 'a shorter signature', candidate: (right: string) => right.slice(0, -1), expected: false },
    { name: 'a longer signature', candidate: (right: string) => `${right}A`, expected: false },
    { name: 'an empty signature', candidate: () => '', expected: false },
    { name: 'a missing signature', candidate: () => null, expected: false },
  ])('accepts or rejects $name: $expected', async ({ candidate, expected }) => {
    const input = { url: 'https://example.test/twilio', params: { CallSid: 'CA1' }, authToken: 'secret' };
    const right = await computeTwilioSignature(input);
    await expect(verifyTwilioSignature({ ...input, signature: candidate(right) })).resolves.toBe(expected);
  });
});
