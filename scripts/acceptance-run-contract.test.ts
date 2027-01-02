import { describe, expect, it } from 'vitest';

describe('acceptance runner contract decisions', () => {
  it('never passes speed when the AI answered from the stand-in, and judges it against the budget when the released AI answered', async () => {
    const { speedResult } = await import('../acceptance/run-contract.mjs');
    const cases = [
      { p90: 0, answeredByStandIn: true, expectedStatus: 'NOT RUN' },
      { p90: 1999, answeredByStandIn: true, expectedStatus: 'NOT RUN' },
      { p90: 2000, answeredByStandIn: true, expectedStatus: 'NOT RUN' },
      { p90: 1999, answeredByStandIn: false, expectedStatus: 'PASS' },
      { p90: 2000, answeredByStandIn: false, expectedStatus: 'PASS' },
      { p90: 2001, answeredByStandIn: false, expectedStatus: 'FAIL' },
      { p90: 0, answeredByStandIn: false, expectedStatus: 'PASS' },
    ];

    for (const testCase of cases) {
      const result = speedResult(testCase.p90, { answeredByStandIn: testCase.answeredByStandIn });
      expect(result.status).toBe(testCase.expectedStatus);
      expect(
        result.detail.startsWith(`product's own time: web first characters p90=${testCase.p90} ms of 2000 ms`),
      ).toBe(true);
    }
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
