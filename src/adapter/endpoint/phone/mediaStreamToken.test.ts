import { describe, expect, it } from 'vitest';
import { mediaStreamPath, mediaStreamToken, parseMediaStreamPath, verifyMediaStreamToken } from './mediaStreamToken';
import type { PhoneEnv } from './PhoneEnv';
import { handlePhoneRoute } from './phoneRoutes';

describe('media stream token', () => {
  it('builds and parses a path without query parameters', () => {
    const path = mediaStreamPath('inq-1', 'token-1');
    expect(path).toBe('/api/phone/twilio/media/inq-1/token-1');
    expect(parseMediaStreamPath(path)).toEqual({ inquiryId: 'inq-1', token: 'token-1' });
    expect(parseMediaStreamPath('/api/phone/twilio/media/inq-1/token-1/extra')).toBeNull();
    expect(parseMediaStreamPath('/api/phone/twilio/media?inquiryId=inq-1&token=token-1')).toBeNull();
  });
  it.each([
    { name: 'the token for this inquiry', inquiryId: 'inq-1', tokenFor: 'inq-1', expected: true },
    { name: 'a token issued for another inquiry', inquiryId: 'inq-1', tokenFor: 'inq-2', expected: false },
    { name: 'an empty token', inquiryId: 'inq-1', tokenFor: null, expected: false },
  ])('accepts $name: $expected', async ({ inquiryId, tokenFor, expected }) => {
    const token = tokenFor === null ? '' : await mediaStreamToken('local-test-token', tokenFor);
    expect(await verifyMediaStreamToken('local-test-token', inquiryId, token)).toBe(expected);
  });

  it('rejects a token made with another secret', async () => {
    const token = await mediaStreamToken('another-secret', 'inq-1');
    expect(await verifyMediaStreamToken('local-test-token', 'inq-1', token)).toBe(false);
  });
});

describe('handlePhoneRoute media stream', () => {
  const forwarded = new Response('forwarded', { status: 201 });
  const createEnv = async (): Promise<PhoneEnv> => ({
    DB: Object.create(null) as D1Database,
    RECORDINGS: Object.create(null) as R2Bucket,
    INQUIRY_CALL_SESSION: {
      idFromName: (inquiryId: string) => ({ inquiryId }),
      get: () => ({ fetch: async () => forwarded }),
    } as unknown as DurableObjectNamespace,
    TWILIO_AUTH_TOKEN: 'local-test-token',
    PUBLIC_BASE_URL: 'https://example.test',
    OPENAI_API_KEY: 'unused',
    OPENAI_REALTIME_MODEL: 'unused',
  });

  it('requires websocket upgrade, rejects wrong tokens, and forwards a valid path', async () => {
    const token = await mediaStreamToken('local-test-token', 'inq-1');
    const env = await createEnv();
    const path = mediaStreamPath('inq-1', token);
    const noUpgrade = await handlePhoneRoute(new Request(`https://example.test${path}`), env);
    expect(noUpgrade?.status).toBe(426);
    const wrong = await handlePhoneRoute(
      new Request(`https://example.test${mediaStreamPath('inq-1', 'wrong')}`, { headers: { Upgrade: 'websocket' } }),
      env,
    );
    expect(wrong?.status).toBe(403);
    const valid = await handlePhoneRoute(
      new Request(`https://example.test${path}`, { headers: { Upgrade: 'websocket' } }),
      env,
    );
    expect(valid).toBe(forwarded);
  });
});

describe('handlePhoneRoute voice webhook configuration', () => {
  it('rejects without PUBLIC_BASE_URL before creating a call', async () => {
    let prepared = false;
    const env = {
      DB: {
        prepare: () => {
          prepared = true;
          throw new Error('call records must not be created');
        },
      },
      TWILIO_AUTH_TOKEN: 'local-test-token',
    } as unknown as PhoneEnv;
    await expect(
      handlePhoneRoute(
        new Request('https://request-address.test/api/phone/twilio/voice', {
          method: 'POST',
          body: 'CallSid=CA123&To=%2B15550100001&From=%2B15550100002',
        }),
        env,
      ),
    ).rejects.toThrow('PUBLIC_BASE_URL');
    expect(prepared).toBe(false);
  });
});
