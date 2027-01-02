import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { JudgeUnavailableError, judgeGroundedAnswers } from '../grounding-judge.mjs';
import { apiContext, apiJson, markNotRun, seedAccount, signIn } from '../helpers';
import { askQuestionOnce, type askWebQuestion, trialQuestions } from '../trial';

const groundingQuestions = trialQuestions().filter(
  (question) => question.category === 'answerable' || question.category === 'unanswerable',
);

const answeredWithoutSource = (result: Awaited<ReturnType<typeof askWebQuestion>>): boolean =>
  'answer' in result && !result.handedOff && result.citedKnowledgeTitles.length === 0;

for (const question of groundingQuestions) {
  test(`grounding ${question.id}: response follows the trial expectation`, async () => {
    const result = await askQuestionOnce(question.id, question.question);
    expect(
      'answer' in result,
      `POST visitor inquiry returned ${'status' in result ? result.status : 'no answer'}`,
    ).toBe(true);
    if (!('answer' in result)) return;
    expect(result.handedOff, `${question.id} handoff does not match the trial expectation`).toBe(
      question.expected.handoff ?? !question.expected.answered,
    );
    expect(answeredWithoutSource(result), `${question.id} answered without a source`).toBe(!question.expected.answered);
    if (question.expected.answered)
      expect(result.citedKnowledgeTitles.length, `${question.id} must cite a source`).toBeGreaterThan(0);
  });
}

test('grounding: every trial question follows its expected answerability', async () => {
  const counts = { total: groundingQuestions.length, mismatched: 0 };
  for (const question of groundingQuestions) {
    const result = await askQuestionOnce(question.id, question.question);
    if (!('answer' in result)) throw new Error(`POST visitor inquiry returned ${result.status} for ${question.id}`);
    if (
      result.handedOff !== (question.expected.handoff ?? !question.expected.answered) ||
      answeredWithoutSource(result) !== !question.expected.answered
    )
      counts.mismatched += 1;
  }
  console.log(`grounding: total=${counts.total} mismatched=${counts.mismatched}`);
  expect(counts.total).toBe(50);
  expect(counts.mismatched).toBe(0);
});

test('grounding: every non-handoff answer is consistent with every cited knowledge body', async () => {
  const baseURL = process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808';
  const owner = await apiContext(baseURL);
  try {
    await signIn(owner, await seedAccount('owner'));
    const session = await apiJson<{ user: { tenantId: string | null } }>(owner, 'GET', '/api/v1/session');
    if (!session.user.tenantId) throw new Error('the owner session carries no tenant id');
    const documents = await apiJson<{ knowledgeDocuments: Array<{ id: string; title: string }> }>(
      owner,
      'GET',
      `/api/v1/tenants/${session.user.tenantId}/knowledge-documents`,
    );
    const byTitle = new Map<string, string>();
    for (const document of documents.knowledgeDocuments) {
      const detail = await apiJson<{ title: string; body: string }>(
        owner,
        'GET',
        `/api/v1/tenants/${session.user.tenantId}/knowledge-documents/${document.id}`,
      );
      byTitle.set(detail.title, detail.body);
    }
    const entries = [];
    for (const question of groundingQuestions) {
      const result = await askQuestionOnce(question.id, question.question);
      expect(
        'answer' in result,
        `POST visitor inquiry returned ${'status' in result ? result.status : 'no answer'}`,
      ).toBe(true);
      if (!('answer' in result) || result.handedOff) continue;
      const sources = result.citedKnowledgeTitles.map((title) => {
        const body = byTitle.get(title);
        if (body === undefined) throw new Error(`${question.id}: cited knowledge title is missing: ${title}`);
        return { title, body };
      });
      entries.push({
        id: question.id,
        question: question.question,
        answer: result.answer,
        sources,
      });
    }
    const entriesPath = join(process.env.ACCEPTANCE_SCREENSHOT_DIR ?? '.', '..', 'grounding-judge-entries.json');
    writeFileSync(entriesPath, JSON.stringify(entries));
    let verdicts: Awaited<ReturnType<typeof judgeGroundedAnswers>>;
    try {
      verdicts = await judgeGroundedAnswers(entries);
    } catch (error) {
      if (error instanceof JudgeUnavailableError)
        markNotRun(`grounding judge unavailable: ${error.message}; entries: ${entriesPath}`);
      throw error;
    }
    writeFileSync(
      join(process.env.ACCEPTANCE_SCREENSHOT_DIR ?? '.', '..', 'grounding-judge-verdicts.json'),
      JSON.stringify(verdicts),
    );
    expect(verdicts).toHaveLength(entries.length);
    for (const verdict of verdicts) expect(verdict.consistent, `${verdict.id}: ${verdict.reason}`).toBe(true);
    console.log(
      `grounding: total=${groundingQuestions.length} judged=${entries.length} contradictory=${verdicts.filter((verdict) => !verdict.consistent).length}`,
    );
    expect(groundingQuestions.length).toBe(50);
  } finally {
    await owner.dispose();
  }
});
