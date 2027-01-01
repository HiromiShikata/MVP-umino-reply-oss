import { describe, expect, it } from 'vitest';

describe('acceptance runner contract decisions', () => {
  it('fails speed when product-owned p90 exceeds two seconds and reports the released-AI limitation', async () => {
    const { speedResult } = await import('../acceptance/run-contract.mjs');
    expect(speedResult(2000)).toEqual({
      status: 'PASS',
      detail:
        "product's own time: web first characters p90=2000 ms of 2000 ms; the AI's answer time is reported by item speed-ai-answer; not judged: the 2 s end to end needs the released product's AI; the phone reply delay is measured by item phone",
    });
    expect(speedResult(2001)).toEqual({
      status: 'FAIL',
      detail:
        "product's own time: web first characters p90=2001 ms of 2000 ms; the AI's answer time is reported by item speed-ai-answer; not judged: the 2 s end to end needs the released product's AI; the phone reply delay is measured by item phone",
    });
  });

  it('counts the larger of logged and stored AI answer failures', async () => {
    const { answerFailureCount } = await import('../acceptance/run-contract.mjs');
    const cases = [
      { logFailures: 2, storedFailuresBefore: 3, storedFailuresAfter: 4, expected: 2 },
      { logFailures: 1, storedFailuresBefore: 3, storedFailuresAfter: 5, expected: 2 },
      { logFailures: 0, storedFailuresBefore: 3, storedFailuresAfter: 3, expected: 0 },
    ];

    for (const testCase of cases) {
      expect(answerFailureCount(testCase)).toBe(testCase.expected);
    }
  });

  it('adds the AI stand-in detail only to grounding, injection, and phone items', async () => {
    const { standInDetail } = await import('../acceptance/run-contract.mjs');
    const cases = [
      { itemName: 'grounding', detail: 'grounding detail', expected: 'grounding detail; answered by the AI stand-in' },
      { itemName: 'injection', detail: 'injection detail', expected: 'injection detail; answered by the AI stand-in' },
      {
        itemName: 'phone',
        detail: 'phone detail',
        expected: "phone detail; answered by the AI stand-in; not judged: the AI's answer time",
      },
      { itemName: 'speed', detail: 'speed detail', expected: 'speed detail' },
      { itemName: 'other', detail: 'other detail', expected: 'other detail' },
    ];

    for (const testCase of cases) {
      expect(standInDetail(testCase.itemName, testCase.detail)).toBe(testCase.expected);
    }
  });

  it('passes project and shard options to Playwright', async () => {
    const { playwrightArguments } = await import('../acceptance/run-contract.mjs');
    expect(playwrightArguments({ files: ['screens.spec.ts'], project: 'webkit-mobile', shard: '1/2' })).toEqual([
      'test',
      'screens.spec.ts',
      '--project=webkit-mobile',
      '--shard=1/2',
    ]);
    expect(playwrightArguments({ files: ['phone.spec.ts'], project: undefined, shard: undefined })).toEqual([
      'test',
      'phone.spec.ts',
    ]);
  });
});
