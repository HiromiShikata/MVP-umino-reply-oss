import { describe, expect, it } from 'vitest';

describe('acceptance prerequisites', () => {
  it.each([
    ['grounding', undefined, undefined, 'no AI service: --ai-base-url was not given'],
    ['injection', undefined, undefined, 'no AI service: --ai-base-url was not given'],
    ['other-companies', undefined, undefined, 'no forbidden-words list: --forbidden-words was not given'],
    ['grounding', 'http://127.0.0.1:1234', undefined, null],
    ['injection', 'http://localhost:1234', undefined, null],
    ['other-companies', undefined, 'forbidden-words.txt', null],
    ['speed', undefined, undefined, null],
    ['speed-ai-answer', undefined, undefined, null],
    ['openai-monthly-cap', undefined, undefined, null],
    ['error-mail', undefined, undefined, null],
    ['restore-30-days', undefined, undefined, null],
  ])('returns the contract reason for %s', async (itemName, aiBaseUrl, forbiddenWords, expected) => {
    const { missingPrerequisite } = await import('../acceptance/prerequisites.mjs');
    expect(missingPrerequisite(itemName, { aiBaseUrl, forbiddenWords })).toBe(expected);
  });
});
