import { describe, expect, it } from 'vitest';
import { computeTwilioSignature } from '../../telephony/twilio/TwilioRequestSignature';
import { escapeXml, handleTwilioVoiceWebhook } from './twilioVoiceWebhook';

const authToken = 'local-test-token';
const url = 'http://localhost:8807/api/phone/twilio/voice';
const params = { CallSid: 'CA123', To: '+15550100001', From: '+15550100002' };
const streamUrl = 'wss://localhost:8807/api/phone/twilio/media/inq-1/abc';

describe('handleTwilioVoiceWebhook', () => {
  it('rejects a request whose signature is missing or wrong, and starts no call', async () => {
    let started = false;
    const startCall = async () => {
      started = true;
      return streamUrl;
    };
    const missing = await handleTwilioVoiceWebhook({ url, params, signature: null, authToken, startCall });
    const wrong = await handleTwilioVoiceWebhook({ url, params, signature: 'forged', authToken, startCall });
    expect([missing.status, wrong.status]).toEqual([403, 403]);
    expect(started).toBe(false);
  });

  it('connects a validly signed call to the media stream with XML-escaped URL and no recording', async () => {
    const signature = await computeTwilioSignature({ url, params, authToken });
    const response = await handleTwilioVoiceWebhook({
      url,
      params,
      signature,
      authToken,
      startCall: async () => streamUrl,
    });
    expect(response.status).toBe(200);
    expect(response.body).toBe(
      '<Response><Connect><Stream url="wss://localhost:8807/api/phone/twilio/media/inq-1/abc" /></Connect></Response>',
    );
    expect(response.body).not.toContain('Record');
  });

  it('rejects a call to a number no phone line owns', async () => {
    const signature = await computeTwilioSignature({ url, params, authToken });
    const response = await handleTwilioVoiceWebhook({
      url,
      params,
      signature,
      authToken,
      startCall: async () => null,
    });
    expect(response.body).toBe('<Response><Reject/></Response>');
  });
});

describe('escapeXml', () => {
  it.each([
    { input: 'a&b', expected: 'a&amp;b' },
    { input: '<"x">', expected: '&lt;&quot;x&quot;&gt;' },
  ])('escapes $input', ({ input, expected }) => {
    expect(escapeXml(input)).toBe(expected);
  });
});
