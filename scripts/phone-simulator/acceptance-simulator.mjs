import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { closedLineHoursAt } from './closedLineHours.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const DATABASE = 'sample-kobo-reply';
const LINE = '+15550100001';
const ANSWER_YES = 'はい';
const ANSWER_NO = 'いいえ';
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
  const steps = [{ utt: scenario.recordingConsent === 'accept' ? ANSWER_YES : ANSWER_NO, silence: 5 }];
  if (scenario.recordingConsent === 'refuse') {
    steps.push({ utt: scenario.transcriptConsent === 'accept' ? ANSWER_YES : ANSWER_NO, silence: 5 });
  }
  for (const question of questions) steps.push({ utt: question, silence: 25 });
  steps.push({ utt: CLOSING, silence: 5 });
  return steps;
};

const replyDelays = (entries) => {
  const delays = [];
  let pendingSpeechAt;
  for (const entry of entries) {
    if (entry.direction === 'out' && entry.type === 'input_audio_buffer.speech_started') {
      pendingSpeechAt = Date.parse(entry.at);
    } else if (
      entry.direction === 'out' &&
      entry.type === 'response.output_audio.delta' &&
      pendingSpeechAt !== undefined
    ) {
      delays.push(Math.round(Date.parse(entry.at) - pendingSpeechAt));
      pendingSpeechAt = undefined;
    }
  }
  return delays;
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

const storedFor = (inquiryId) => {
  const databaseDirectory = requireEnvironment('ACCEPTANCE_LOCAL_DB_DIR');
  const repoDirectory = process.env.ACCEPTANCE_REPO_DIR ?? resolve(here, '..', '..');
  if (!/^[A-Za-z0-9_-]+$/.test(inquiryId)) throw new Error('the inquiry id from the stream is not a plain identifier');
  const sql =
    'SELECT c.recording_storage_key AS recording, ' +
    '(SELECT COUNT(*) FROM inquiry_call_transcript_segments s WHERE s.inquiry_call_id = c.id) AS segments ' +
    `FROM inquiry_calls c WHERE c.inquiry_id = '${inquiryId}'`;
  const output = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', DATABASE, '--local', '--persist-to', databaseDirectory, '--json', '--command', sql],
    { cwd: repoDirectory, encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const parsed = JSON.parse(output.slice(output.indexOf('[')));
  const rows = parsed[0]?.results ?? [];
  if (rows.length !== 1) throw new Error(`expected one inquiry_calls row for the call, found ${rows.length}`);
  return { recordingStored: rows[0].recording !== null, transcriptStored: Number(rows[0].segments) > 0 };
};

const loadPlaceCall = async () => {
  process.env.SIMULATOR_BASE_URL ??= requireEnvironment('ACCEPTANCE_BASE_URL').replace(/\/$/, '');
  const modulePath = resolve(here, 'simulate-calls.mjs');
  return (await import(pathToFileURL(modulePath).href)).placeCall;
};

let seeded;
const ensureTestLines = () => {
  seeded ??= (() => {
    const databaseDirectory = requireEnvironment('ACCEPTANCE_LOCAL_DB_DIR');
    const repoDirectory = process.env.ACCEPTANCE_REPO_DIR ?? resolve(here, '..', '..');
    const closedLineHours = closedLineHoursAt(Date.now());
    const hours = { start: closedLineHours.open, end: closedLineHours.close };
    const seedDirectory = mkdtempSync(join(tmpdir(), 'phone-seed-'));
    const seedFile = join(seedDirectory, 'seed.sql');
    writeFileSync(
      seedFile,
      `${readFileSync(resolve(here, 'seed-phone-test-data.sql'), 'utf8')}\nUPDATE phone_lines SET business_hours_json = '${JSON.stringify(hours)}' WHERE id = 'phone-line-test-closed';\n`,
    );
    try {
      execFileSync(
        'npx',
        ['wrangler', 'd1', 'execute', DATABASE, '--local', '--persist-to', databaseDirectory, '--file', seedFile],
        { cwd: repoDirectory, encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'] },
      );
    } finally {
      rmSync(seedDirectory, { recursive: true, force: true });
    }
  })();
  return seeded;
};

let counter = 0;
const place = async (scenario) => {
  const logPath = requireEnvironment('FAKE_REALTIME_LOG');
  ensureTestLines();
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
  const stored = storedFor(result.inquiryId);
  return {
    spokenByProduct: spokenByProduct(entries),
    replyDelaysMs: replyDelays(entries),
    recordingStored: stored.recordingStored,
    transcriptStored: stored.transcriptStored,
  };
};

export const simulator = { place };
