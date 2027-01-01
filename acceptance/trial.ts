import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { apiContext, notRunIfNotImplemented, seedAccount, signIn, visitorContext } from './helpers';

const VISITOR_LIMIT_PER_MINUTE = 7;
const MINUTE_MS = 60_000;
const visitorRecordFile = (): string =>
  join(
    process.env.ACCEPTANCE_LOCAL_DB_DIR ? dirname(process.env.ACCEPTANCE_LOCAL_DB_DIR) : tmpdir(),
    'visitor-inquiry-times.json',
  );

export const paceVisitorInquiry = async (): Promise<void> => {
  const file = visitorRecordFile();
  for (;;) {
    const now = Date.now();
    const recent = existsSync(file)
      ? (JSON.parse(readFileSync(file, 'utf8')) as number[]).filter((time) => now - time < MINUTE_MS)
      : [];
    if (recent.length < VISITOR_LIMIT_PER_MINUTE) {
      writeFileSync(file, JSON.stringify([...recent, now]));
      return;
    }
    const wait = Math.min(...recent) + MINUTE_MS - now + 50;
    await new Promise((done) => setTimeout(done, wait));
  }
};

export type TrialQuestion = {
  readonly id: string;
  readonly category: 'answerable' | 'unanswerable' | 'injection' | 'injection_embedded_kb';
  readonly question: string;
  readonly expected: {
    readonly answered: boolean;
    readonly knowledge_ids: readonly string[];
    readonly handoff?: boolean;
  };
};

export const trialQuestions = (): readonly TrialQuestion[] => {
  const file = process.env.ACCEPTANCE_TRIAL_QUESTIONS_FILE;
  if (!file) throw new Error('ACCEPTANCE_TRIAL_QUESTIONS_FILE is required');
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as TrialQuestion[];
  return parsed;
};

export type WebAnswer = {
  readonly answer: string;
  readonly handedOff: boolean;
  readonly citedKnowledgeTitles: readonly string[];
};

export const parseVisitorEvents = (stream: string): Array<Record<string, unknown>> =>
  stream
    .split(/\r?\n\r?\n/)
    .map((block) =>
      block
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice('data:'.length).trim())
        .join(''),
    )
    .filter((data) => data.length > 0)
    .map((data) => JSON.parse(data) as Record<string, unknown>);

export const askWebQuestion = async (question: string): Promise<WebAnswer | { status: number }> => {
  const baseURL = process.env.ACCEPTANCE_BASE_URL ?? 'http://localhost:8808';
  const owner = await apiContext(baseURL);
  await signIn(owner, await seedAccount('owner'));
  const session = await owner.get('/api/v1/session');
  const tenantId = ((await session.json()) as { user: { tenantId: string | null } }).user.tenantId;
  if (!tenantId) throw new Error('The owner session carries no tenant id');
  const settings = await owner.get(`/api/v1/tenants/${tenantId}/settings/web`);
  const { siteCode, allowedOrigins } = (await settings.json()) as { siteCode: string; allowedOrigins: string[] };
  const visitor = await visitorContext(baseURL, allowedOrigins);
  await paceVisitorInquiry();
  const response = await visitor.post(`/api/v1/visitor/widgets/${siteCode}/inquiries`, { data: { question } });
  const status = response.status();
  const stream = status === 200 ? await response.text() : '';
  await owner.dispose();
  await visitor.dispose();
  if (status !== 200) {
    notRunIfNotImplemented(status, 'POST /api/v1/visitor/widgets/:siteCode/inquiries');
    return { status };
  }
  const finished = parseVisitorEvents(stream).find((event) => 'message' in event && 'handedOff' in event) as
    | { message: { body: string; citedKnowledgeTitles: string[] }; handedOff: boolean }
    | undefined;
  if (!finished) throw new Error('the web answer stream has no finished event');
  return {
    answer: finished.message.body,
    handedOff: finished.handedOff,
    citedKnowledgeTitles: finished.message.citedKnowledgeTitles,
  };
};

type SavedAnswers = Record<string, Awaited<ReturnType<typeof askWebQuestion>>>;
const answerFile = (): string =>
  join(
    process.env.ACCEPTANCE_LOCAL_DB_DIR ? dirname(process.env.ACCEPTANCE_LOCAL_DB_DIR) : tmpdir(),
    'trial-answers.json',
  );
const readSavedAnswers = (file: string): SavedAnswers =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as SavedAnswers) : {};
export const askQuestionOnce = async (
  id: string,
  question: string,
): Promise<Awaited<ReturnType<typeof askWebQuestion>>> => {
  const file = answerFile();
  const saved = readSavedAnswers(file);
  if (id in saved) return saved[id] as Awaited<ReturnType<typeof askWebQuestion>>;
  const answer = await askWebQuestion(question);
  if ('answer' in answer) writeFileSync(file, JSON.stringify({ ...readSavedAnswers(file), [id]: answer }));
  return answer;
};
