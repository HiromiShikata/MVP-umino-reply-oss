import { describe, expect, it } from 'vitest';
import { type RealtimeUsage, realtimeResponseCostMicroYen, transcriptionCostMicroYen } from './PhoneAiCost';

describe('realtimeResponseCostMicroYen', () => {
  it.each([
    {
      usage: {
        input_token_details: { text_tokens: 10, audio_tokens: 20 },
        output_token_details: { text_tokens: 30, audio_tokens: 40 },
      },
      expected: 10 * 600 + 20 * 4800 + 30 * 3600 + 40 * 9600,
    },
    {
      usage: {
        input_token_details: {
          text_tokens: 100,
          audio_tokens: 50,
          cached_tokens: 30,
          cached_tokens_details: { text_tokens: 20, audio_tokens: 10 },
        },
        output_token_details: { text_tokens: 2, audio_tokens: 3 },
      },
      expected: 80 * 600 + 40 * 4800 + 30 * 60 + 2 * 3600 + 3 * 9600,
    },
    { usage: {}, expected: 0 },
  ])('charges $expected micro yen', ({ usage, expected }) => {
    expect(realtimeResponseCostMicroYen(usage as RealtimeUsage)).toBe(expected);
  });
});

describe('transcriptionCostMicroYen', () => {
  it.each([
    { receivedAudioSeconds: 0, expected: 0 },
    { receivedAudioSeconds: 1, expected: 11250 },
    { receivedAudioSeconds: 1.000001, expected: 11251 },
    { receivedAudioSeconds: 60, expected: 675000 },
  ])('charges $receivedAudioSeconds seconds as $expected micro yen', ({ receivedAudioSeconds, expected }) => {
    expect(transcriptionCostMicroYen(receivedAudioSeconds)).toBe(expected);
  });
});
