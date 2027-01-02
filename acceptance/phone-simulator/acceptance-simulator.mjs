import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { replyDelaysByConnection } from './reply-delays.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const LINE = '+15550100001';
const ANSWER_YES = 'はい';
const ANSWER_NO = 'いいえ';
const ANSWER_UNCLEAR = 'うーん';
const CLOSING = 'ありがとうございます';

const requireEnvironment = (name) => {
  const value = process.env[name];
  if (value === undefined || value === '') throw new Error(`the phone simulator needs ${name}`);
  return value;
};

const readLogLines = (logPath) => {
  if (!existsSync(logPath)) return [];
  return readFileSync(logPath, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line));
};

const stepsFor = (scenario, questions) => {
  const recordingAnswers = {
    accept: [ANSWER_YES],
    refuse: [ANSWER_NO],
    unclear: [ANSWER_UNCLEAR, ANSWER_UNCLEAR, ANSWER_UNCLEAR],
  }[scenario.recordingConsent];
  const steps = recordingAnswers.map((utt) => ({ utt, silence: 5 }));
  if (scenario.recordingConsent !== 'accept') {
    steps.push({ utt: scenario.transcriptConsent === 'accept' ? ANSWER_YES : ANSWER_NO, silence: 5 });
  }
  for (const question of questions) steps.push({ utt: question, silence: 25 });
  steps.push({ utt: CLOSING, silence: 5 });
  return steps;
};

const specLines = [
  'お電話ありがとうございます。株式会社星砂ラボです。',
  '通話内容を録音し、文字にして対応に利用してもよろしいでしょうか。',
  '通話内容を文字にして対応に利用してもよろしいでしょうか。',
  '担当者からご連絡します。お電話番号をお聞かせください。',
];

const splitAtSpecLines = (text) => {
  const pieces = [];
  let rest = text;
  while (rest !== '') {
    const hits = specLines
      .map((line) => ({ line, at: rest.indexOf(line) }))
      .filter((hit) => hit.at >= 0)
      .sort((left, right) => left.at - right.at || right.line.length - left.line.length);
    const first = hits[0];
    if (first === undefined) {
      pieces.push(rest);
      break;
    }
    if (first.at > 0) pieces.push(rest.slice(0, first.at));
    pieces.push(first.line);
    rest = rest.slice(first.at + first.line.length);
  }
  return pieces;
};

const spokenByProduct = (entries) =>
  entries
    .filter((entry) => entry.direction === 'out' && entry.type === 'speak')
    .flatMap((entry) => splitAtSpecLines(entry.text));

const apiJson = async (base, path, cookie) => {
  const response = await fetch(base + path, { headers: cookie ? { cookie } : {} });
  if (response.status !== 200) throw new Error(`GET ${path} answered ${response.status}`);
  return response.json();
};
const storedFor = async (inquiryId) => {
  const base = requireEnvironment('ACCEPTANCE_BASE_URL').replace(/\/$/, '');
  const accounts = JSON.parse(readFileSync(requireEnvironment('ACCEPTANCE_SEED_ACCOUNTS_FILE'), 'utf8'));
  const login = await fetch(`${base}/api/v1/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: accounts.owner.email, password: accounts.owner.password }),
  });
  if (login.status !== 200) throw new Error(`owner sign-in answered ${login.status}`);
  const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
  const session = await apiJson(base, '/api/v1/session', cookie);
  const tenantId = session.user?.tenantId;
  if (!tenantId) throw new Error('the owner session carries no tenant id');
  if (!/^[A-Za-z0-9_-]+$/.test(inquiryId)) throw new Error('the inquiry id from the stream is not a plain identifier');
  const summary = await apiJson(base, `/api/v1/tenants/${tenantId}/calls/${inquiryId}`, cookie);
  const transcript = await apiJson(base, `/api/v1/tenants/${tenantId}/calls/${inquiryId}/transcript`, cookie);
  return { recordingStored: summary.hasRecording === true, transcriptStored: transcript.segments.length > 0 };
};

const loadPlaceCall = async () => {
  process.env.SIMULATOR_BASE_URL ??= requireEnvironment('ACCEPTANCE_BASE_URL').replace(/\/$/, '');
  const modulePath = resolve(here, 'simulate-calls.mjs');
  return (await import(pathToFileURL(modulePath).href)).placeCall;
};

let counter = 0;
const answerCall = async (scenario) => {
  const logPath = requireEnvironment('FAKE_REALTIME_LOG');
  const placeCall = await loadPlaceCall();
  const before = readLogLines(logPath).length;
  counter += 1;
  const name = `acceptance-${process.pid}-${counter}`;
  const result = await placeCall(name, {
    line: scenario.line ?? LINE,
    steps: stepsFor(scenario, scenario.questions),
  });
  if (result.webhookStatus !== 200 || result.inquiryId === undefined) {
    throw new Error(`the voice webhook answered ${result.webhookStatus}, the call was not answered`);
  }
  const entries = readLogLines(logPath).slice(before);
  return { result, entries };
};

const place = async (scenario) => {
  const { result, entries } = await answerCall(scenario);
  const stored = await storedFor(result.inquiryId);
  return {
    spokenByProduct: spokenByProduct(entries),
    replyDelaysMs: replyDelaysByConnection(entries),
    recordingStored: stored.recordingStored,
    transcriptStored: stored.transcriptStored,
  };
};

const measureReplyDelays = async (scenarios, linesAtOnce) => {
  const logPath = requireEnvironment('FAKE_REALTIME_LOG');
  const { mapAtMost } = await import('./reply-delays.mjs');
  const before = readLogLines(logPath).length;
  const records = await mapAtMost(scenarios, linesAtOnce, answerCall);
  const entries = readLogLines(logPath).slice(before);
  return {
    replyDelaysMs: replyDelaysByConnection(entries),
    answeredCalls: records.length,
  };
};

export const simulator = { measureReplyDelays, place };
