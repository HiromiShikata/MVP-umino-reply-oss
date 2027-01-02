import { describe, expect, it } from 'vitest';

type AnswerResult = { status: string; detail: string; [key: string]: unknown };

describe('answer engine acceptance verdict', () => {
  it('counts answer engine failures and fails web-answer items when any answer failed', async () => {
    const answerEngine = await import('../acceptance/answer-engine.mjs');
    expect(answerEngine.failedAnswerCount('ok\nanswer engine failed: HTTP 401\nanswer engine failed: timeout')).toBe(2);

    const result = { status: 'PASS', detail: 'all checks passed', evidence: 'run-1' } satisfies AnswerResult;
    for (const itemName of ['grounding', 'injection', 'speed-product-owned']) {
      expect(answerEngine.withAnswerEngineVerdict(itemName, result, 2)).toEqual({
        ...result,
        status: 'FAIL',
        detail: '2 answers failed in the AI engine of the product; all checks passed',
      });
    }
    expect(answerEngine.withAnswerEngineVerdict('isolation', result, 2)).toBe(result);
    expect(answerEngine.withAnswerEngineVerdict('grounding', result, 0)).toBe(result);
  });
});
