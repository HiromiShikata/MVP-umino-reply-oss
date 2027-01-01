export const syntheticSpeechShapedAudioNote =
  'Synthetic speech-shaped audio generated in memory; it is not human speech.';

const speechShapedPayload = Buffer.from(
  Array.from({ length: 160 }, (_, index) => 128 + Math.round(40 * Math.sin(index / 4))),
).toString('base64');

export const createTwilioMediaStreamSimulator = (streamSid = 'MZ123') => ({
  connected: () => JSON.stringify({ event: 'connected', protocol: 'Call', version: '1.0.0' }),
  start: () =>
    JSON.stringify({
      event: 'start',
      sequenceNumber: '1',
      start: {
        accountSid: 'AC123',
        streamSid,
        callSid: 'CA123',
        customParameters: { tenantId: 'tenant-1', inquiryId: 'inquiry-1' },
        mediaFormat: { encoding: 'audio/x-mulaw', sampleRate: 8000, channels: 1 },
      },
      streamSid,
    }),
  media: (payload = speechShapedPayload) =>
    JSON.stringify({
      event: 'media',
      sequenceNumber: '2',
      streamSid,
      media: { track: 'inbound', chunk: '1', timestamp: '20', payload },
    }),
  dtmf: (digit: string) =>
    JSON.stringify({ event: 'dtmf', sequenceNumber: '3', streamSid, dtmf: { track: 'inbound', digit } }),
  stop: () =>
    JSON.stringify({ event: 'stop', sequenceNumber: '4', streamSid, stop: { accountSid: 'AC123', callSid: 'CA123' } }),
});
