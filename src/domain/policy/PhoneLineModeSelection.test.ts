import { describe, expect, it } from 'vitest';
import type { PhoneLineModes } from './PhoneLineModeSelection';
import { effectivePhoneLineModes } from './PhoneLineModeSelection';

const listenOnlyAnnounce: PhoneLineModes = { receptionMode: 'listen_only', recordingMode: 'announce_recording' };
const answerAsk: PhoneLineModes = { receptionMode: 'answer_registered', recordingMode: 'ask_consent' };

describe('effectivePhoneLineModes', () => {
  const cases: ReadonlyArray<{
    name: string;
    state: 'released' | 'unreleased';
    stored: PhoneLineModes;
    expected: PhoneLineModes;
  }> = [
    {
      name: 'released keeps the stored listen-only line',
      state: 'released',
      stored: listenOnlyAnnounce,
      expected: listenOnlyAnnounce,
    },
    { name: 'released keeps the stored answer line', state: 'released', stored: answerAsk, expected: answerAsk },
    {
      name: 'unreleased ignores a stored listen-only line',
      state: 'unreleased',
      stored: listenOnlyAnnounce,
      expected: answerAsk,
    },
    {
      name: 'unreleased keeps the current behaviour for an answer line',
      state: 'unreleased',
      stored: answerAsk,
      expected: answerAsk,
    },
  ];
  it.each(cases)('$name', ({ state, stored, expected }) => {
    expect(effectivePhoneLineModes(state, stored)).toEqual(expected);
  });
});
