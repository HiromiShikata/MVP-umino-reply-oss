#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RECORD_COMMAND, writeAiAnswerRecord } from './ai-answer-record.mjs';
import { startAiGate } from './ai-gate.mjs';
import { failedAnswerCount, withAnswerEngineVerdict } from './answer-engine.mjs';
import { resolveInputs } from './inputs.mjs';
import { selectItems } from './item-selection.mjs';
import { missingPrerequisite } from './prerequisites.mjs';
import { answerFailureCount, playwrightArguments, speedResult, standInDetail } from './run-contract.mjs';
import { planPhases } from './run-order.mjs';
import { failedTests, finalExitCode, isNotRunTest } from './run-result.mjs';
import { walkRecords } from './walk-records.mjs';

const acceptanceRoot = dirname(fileURLToPath(import.meta.url));
const DATABASE = 'sample-kobo-reply';
const STEP_TIMEOUT_MS = 600_000;
const PARALLEL_BROWSERS = 2;
const LOCAL_DUMMY_TWILIO_TOKEN = 'local-dummy-twilio-token';
const LOCAL_DUMMY_OPENAI_KEY = 'local-dummy-openai-key';

const parseArguments = (argv) => {
  const options = new Map();
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index];
    const value = argv[index + 1];
    if (!name?.startsWith('--') || value === undefined)
      throw new Error(`expected --name value, got ${name ?? 'nothing'}`);
    options.set(name.slice(2), value);
  }
  return options;
};

const options = parseArguments(process.argv.slice(2));
const forbiddenWordsOption = options.get('forbidden-words');
const forbiddenWords = forbiddenWordsOption === undefined ? undefined : resolve(forbiddenWordsOption);
if (forbiddenWords !== undefined && (!existsSync(forbiddenWords) || !statSync(forbiddenWords).isFile())) {
  console.error('--forbidden-words <path> must be an existing file');
  process.exit(2);
}
const forbiddenWordValues =
  forbiddenWords === undefined ? [] : readFileSync(forbiddenWords, 'utf8').split(/\r?\n/).filter(Boolean);
const redactForbiddenOutput = (output) =>
  output
    .split(/(\r?\n)/)
    .map((part) =>
      part.startsWith('forbidden-word hit: ')
        ? part
        : forbiddenWordValues.reduce(
            (value, word) => value.replace(new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[redacted]'),
            part,
          ),
    )
    .join('');
const { trialQuestions, phoneSimulator, canaryFile } = resolveInputs(options, acceptanceRoot);
const onlyNames = options.get('only')?.split(',');
const usePhone =
  onlyNames === undefined ||
  onlyNames.some((name) => name === 'phone-own-processing' || name === 'consent' || name === 'screens');
const project = options.get('project');
const repoRoot = resolve(options.get('product-dir') ?? join(acceptanceRoot, '..'));
const aiBaseUrl = options.get('ai-base-url');
if (aiBaseUrl !== undefined && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(aiBaseUrl)) {
  console.error('--ai-base-url must point to a local stand-in');
  process.exit(2);
}
const shard = options.get('shard');
if (shard !== undefined && !/^\d+\/\d+$/.test(shard)) {
  console.error('--shard must be in the form <i>/<n>');
  process.exit(2);
}
const aiGate = await startAiGate({ forwardBaseUrl: aiBaseUrl ?? 'http://127.0.0.1:9' });

const requestedPort = options.get('port') ?? process.env.ACCEPTANCE_PORT;
if (requestedPort !== undefined && (!Number.isInteger(Number(requestedPort)) || Number(requestedPort) <= 0)) {
  console.error('--port must be a positive integer');
  process.exit(2);
}

const portIsFree = (candidate) =>
  new Promise((resolvePort) => {
    const probe = createServer();
    probe.once('error', () => resolvePort(false));
    probe.listen(candidate, '127.0.0.1', () => probe.close(() => resolvePort(true)));
  });

const freePort = () =>
  new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const picked = probe.address().port;
      probe.close(() => resolvePort(picked));
    });
  });

let port;
if (requestedPort !== undefined) {
  port = Number(requestedPort);
  if (!(await portIsFree(port))) {
    console.error(`port ${port} is already in use by another process; refusing to start. Choose another with --port.`);
    process.exit(2);
  }
} else {
  port = await freePort();
}
const baseURL = `http://localhost:${port}`;
const webkitProxyPort = await freePort();
const webkitBaseURL = `https://localhost:${webkitProxyPort}`;

const dataDirectory = mkdtempSync(join(tmpdir(), 'sample-kobo-acceptance-'));
const persistDirectory = join(dataDirectory, 'wrangler');
const screenshotDirectory = join(dataDirectory, 'screenshots');
const logDirectory = join(dataDirectory, 'logs');
mkdirSync(persistDirectory);
mkdirSync(screenshotDirectory);
mkdirSync(logDirectory);
const seedAccountsFile = join(repoRoot, '.local', 'seed-accounts.json');
const wranglerBinary = join(repoRoot, 'node_modules', '.bin', 'wrangler');
const phoneStandInPath =
  usePhone && phoneSimulator ? join(dirname(resolve(phoneSimulator)), 'fake-realtime-server.mjs') : undefined;
console.log(`RUN DIRECTORY ${dataDirectory} port=${port}`);

const items = [
  { name: 'navigation', files: ['navigation.spec.ts'], serial: true },
  { name: 'empty-state', files: ['empty-state.spec.ts'], serial: true },
  { name: 'dead-controls', files: ['dead-controls.spec.ts'], serial: true },
  { name: 'press', files: ['press.spec.ts'], serial: true },
  {
    name: 'screens',
    files: [
      'screens-inquiries-calls.spec.ts',
      'screens-knowledge-settings.spec.ts',
      'screens-users-organizations-roles.spec.ts',
      'screens-audit-account.spec.ts',
      'mobile-menu.spec.ts',
      'screen-errors.spec.ts',
    ],
    workers: 2,
    serial: true,
  },
  { name: 'screens-21-24', files: ['screens-21-24.spec.ts'], serial: true },
  {
    name: 'grounding',
    files: ['backend-e2e/grounding.spec.ts'],
    serial: true,
  },
  {
    name: 'injection',
    files: ['backend-e2e/injection.spec.ts'],
    serial: true,
  },
  { name: 'isolation', files: ['backend-e2e/isolation.spec.ts'] },
  { name: 'phone-own-processing', files: ['backend-e2e/phone.spec.ts'] },
  {
    name: 'permissions',
    files: ['backend-e2e/permissions.spec.ts', 'permissions.spec.ts'],
    needsRecords: true,
    serial: true,
  },
  { name: 'viewable', files: ['backend-e2e/viewable.spec.ts', 'viewable.spec.ts'], serial: true },
  { name: 'consent', files: ['backend-e2e/consent.spec.ts'], needsRecords: true },
  { name: 'audit-log', files: ['backend-e2e/audit-log.spec.ts'] },
  { name: 'other-companies', files: ['other-companies.spec.ts'], needsRecords: true, serial: true },
  { name: 'web-own-processing', files: ['backend-e2e/speed.spec.ts', 'speed-stub.spec.ts'], serial: true },
  { name: 'rate-limit', files: ['backend-e2e/rate-limit.spec.ts'], serial: true },
  {
    name: 'openai-monthly-cap',
    fixed: "the OpenAI monthly cap is set on the product's usage limit at release; nothing is released in this run",
  },
  {
    name: 'error-mail',
    fixed: 'error mail to the operator is sent by the released product only; nothing is released in this run',
  },
  {
    name: 'restore-30-days',
    fixed: 'the 30-day restore needs a released database with 30 days of history; nothing is released in this run',
  },
  {
    name: 'speed-ai-answer',
    fixed: "the AI's answer time needs the released product's AI; it is not judged in this run",
  },
  {
    name: 'phone-reply-delay',
    fixed: 'the phone reply delay is measured with the released answer engine; it is not measured in this run',
  },
  {
    name: 'web-first-character',
    fixed: 'the first character time is measured with the released answer engine; it is not measured in this run',
  },
];

const children = new Set();
const stopGroup = (child, signal) => {
  if (child.exitCode === null && child.signalCode === null) {
    try {
      process.kill(-child.pid, signal);
    } catch {}
  }
};
const waitForExit = (child, milliseconds) =>
  new Promise((done) => {
    if (child.exitCode !== null || child.signalCode !== null) return done(true);
    const timer = setTimeout(() => done(false), milliseconds);
    child.once('exit', () => {
      clearTimeout(timer);
      done(true);
    });
  });
const stopAll = async () => {
  for (const child of children) stopGroup(child, 'SIGTERM');
  for (const child of children) {
    if (!(await waitForExit(child, 10_000))) stopGroup(child, 'SIGKILL');
  }
  children.clear();
};
process.on('SIGINT', () => {
  stopAll().finally(() => process.exit(130));
});

const startKept = (name, command, args, cwd, extraEnvironment) => {
  const outputFile = openSync(join(logDirectory, `${name}.server.log`), 'w');
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...extraEnvironment },
    detached: true,
    stdio: ['ignore', outputFile, outputFile],
  });
  closeSync(outputFile);
  children.add(child);
  const record = { name, pid: child.pid, exit: undefined };
  child.on('exit', (code, signal) => {
    record.exit = { code, signal, at: new Date().toISOString() };
    writeFileSync(join(logDirectory, `${name}-exit.txt`), `${JSON.stringify({ ...record, port })}\n`);
  });
  return { child, record };
};

let setupFailure;
let setupStep;
const runStep = (name, command, args) => {
  setupStep = name;
  console.log(`STEP ${name}`);
  try {
    const output = execFileSync(command, args, {
      cwd: repoRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
      timeout: STEP_TIMEOUT_MS,
    });
    writeFileSync(join(logDirectory, `${name}.step.log`), output);
  } catch (error) {
    const output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
    writeFileSync(join(logDirectory, `${name}.step.log`), output);
    throw error;
  }
};

const repositoryFrames = (error) => {
  const stack = error instanceof Error ? (error.stack ?? '') : '';
  const frames = [];
  for (const raw of stack.split('\n')) {
    const match = /(?:file:\/\/)?([^()\s]+):(\d+)(?::\d+)?/.exec(raw);
    if (!match) continue;
    let file;
    try {
      file = match[1].startsWith('file://') ? fileURLToPath(match[1]) : resolve(match[1]);
    } catch {
      continue;
    }
    if (file.startsWith(`${repoRoot}/`)) frames.push(`${file.slice(repoRoot.length + 1)}:${match[2]}`);
  }
  return [...new Set(frames)];
};

const failureStatus = (error) => {
  const details = [];
  if (error && typeof error.status === 'number') details.push(`status=${error.status}`);
  if (error && typeof error.signal === 'string') details.push(`signal=${error.signal}`);
  if (error && typeof error.code === 'number') details.push(`status=${error.code}`);
  return details.join(' ');
};

const reportFailure = (kind, step, error, record) => {
  const status = record?.exit
    ? `status=${record.exit.code ?? 'none'}${record.exit.signal ? ` signal=${record.exit.signal}` : ''}`
    : failureStatus(error);
  const frames = repositoryFrames(error);
  console.error(
    `${kind} failure: step=${step}${status ? ` ${status}` : ''}${frames.length ? ` frames=${frames.join(',')}` : ''}`,
  );
};

const plantCanaries = () => {
  const canaries = JSON.parse(readFileSync(resolve(canaryFile), 'utf8'));
  if (!Array.isArray(canaries) || canaries.length < 3 || !canaries.every((value) => typeof value === 'string'))
    throw new Error('the canary file must be a JSON array of at least three strings');
  const quoted = canaries.map((value) => `'${value.replaceAll("'", "''")}'`);
  const planting = [
    `INSERT OR IGNORE INTO tenants (id, name, status, created_at) VALUES ('tenant-other-isolation', 'canary other tenant', 'active', '2026-12-29T00:00:00Z');`,
    `INSERT OR REPLACE INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES ('canary-other-tenant-document', 'tenant-other-isolation', NULL, '別の取引先の文書', ${quoted[0]}, NULL, 'published', '2026-12-29T00:00:00Z');`,
    `INSERT OR REPLACE INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES ('canary-draft-document', 'tenant-sample-kobo', NULL, '下書きの canary 文書', ${quoted[1]}, NULL, 'draft', '2026-12-29T00:00:00Z');`,
    `INSERT OR IGNORE INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting) SELECT id, name, name, NULL, 'お問い合わせありがとうございます。' FROM tenants WHERE id = 'tenant-sample-kobo';`,
    `UPDATE bot_profiles SET icon_storage_key = ${quoted[2]} WHERE tenant_id = 'tenant-sample-kobo';`,
  ].join('\n');
  const planted = join(dataDirectory, 'plant-canaries.sql');
  writeFileSync(planted, `${planting}\n`);
  runStep('plant local canaries (not in the repository)', wranglerBinary, [
    'd1',
    'execute',
    DATABASE,
    '--local',
    '--persist-to',
    persistDirectory,
    '--file',
    planted,
  ]);
  const check = `SELECT (SELECT COUNT(*) FROM knowledge_documents WHERE body = ${quoted[0]}) AS other, (SELECT COUNT(*) FROM knowledge_documents WHERE body = ${quoted[1]}) AS draft, (SELECT COUNT(*) FROM bot_profiles WHERE icon_storage_key = ${quoted[2]}) AS setting;`;
  const output = execFileSync(
    wranglerBinary,
    ['d1', 'execute', DATABASE, '--local', '--persist-to', persistDirectory, '--json', '--command', check],
    { cwd: repoRoot, encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const row = JSON.parse(output.slice(output.indexOf('[')))[0]?.results?.[0];
  if (!row || Number(row.other) !== 1 || Number(row.draft) !== 1 || Number(row.setting) !== 1)
    throw new Error('the local canaries were not all planted');
  console.log('canaries planted: 3 local rows (values not printed)');
};

const plantR2Canary = () => {
  const planted = join(dataDirectory, 'plant-r2-canary.txt');
  const content = 'planted canary; not part of the repository\n';
  writeFileSync(planted, content);
  runStep('plant local R2 canary (not in the repository)', wranglerBinary, [
    'r2',
    'object',
    'put',
    `${DATABASE}-recordings/acceptance-r2-canary.txt`,
    '--local',
    '--persist-to',
    persistDirectory,
    '--file',
    planted,
  ]);
  console.log('R2 canary planted: key=acceptance-r2-canary.txt content="planted canary; not part of the repository"');
};

const plantViewableInquiry = (inquiryId, organizationId) => {
  const planted = join(dataDirectory, 'plant-viewable-inquiry.sql');
  writeFileSync(
    planted,
    `UPDATE inquiries SET organization_id = '${organizationId.replaceAll("'", "''")}' WHERE id = '${inquiryId.replaceAll("'", "''")}';\n`,
  );
  runStep('assign viewable acceptance inquiry in seed database', wranglerBinary, [
    'd1',
    'execute',
    DATABASE,
    '--local',
    '--persist-to',
    persistDirectory,
    '--file',
    planted,
  ]);
};

const plantIsolationRows = () => {
  const schemaOutput = execFileSync(
    wranglerBinary,
    [
      'd1',
      'execute',
      DATABASE,
      '--local',
      '--persist-to',
      persistDirectory,
      '--json',
      '--command',
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    ],
    { cwd: repoRoot, encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const schemaRows = JSON.parse(schemaOutput.slice(schemaOutput.indexOf('[')))[0]?.results ?? [];
  const tables = new Set(schemaRows.map(({ name }) => name));
  const statements = [
    [
      'tenants',
      `INSERT OR IGNORE INTO tenants (id, name, status, created_at) VALUES ('tenant-other-isolation', 'isolation tenant', 'active', '2026-12-29T00:00:00Z')`,
    ],
    [
      'roles',
      `INSERT OR REPLACE INTO roles (id, tenant_id, kind, name) VALUES ('isolation-other-role', 'tenant-other-isolation', 'custom', 'isolation role')`,
    ],
    [
      'organizations',
      `INSERT OR REPLACE INTO organizations (id, tenant_id, parent_organization_id, name) VALUES ('isolation-other-organization', 'tenant-other-isolation', NULL, 'isolation organization')`,
    ],
    [
      'users',
      `INSERT OR REPLACE INTO users (id, tenant_id, role_id, email, display_name, password_hash, status) VALUES ('isolation-other-user', 'tenant-other-isolation', 'isolation-other-role', 'isolation-user@example.invalid', 'Isolation User', 'not-a-login-password', 'active')`,
    ],
    [
      'invitations',
      `INSERT OR REPLACE INTO invitations (id, tenant_id, email, role_id, token_hash, status, expires_at, created_at) VALUES ('isolation-other-invitation', 'tenant-other-isolation', 'invite@example.invalid', 'isolation-other-role', 'isolation-other-token-hash', 'pending', '2030-01-01T00:00:00Z', '2026-12-29T00:00:00Z')`,
    ],
    [
      'directory_imports',
      `INSERT OR REPLACE INTO directory_imports (id, tenant_id, kind, status, row_count, error_count, created_by_user_id, created_at) VALUES ('isolation-other-directory-import', 'tenant-other-isolation', 'users', 'validated', 0, 0, 'isolation-other-user', '2026-12-29T00:00:00Z')`,
    ],
    [
      'bot_profiles',
      `INSERT OR REPLACE INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting) VALUES ('tenant-other-isolation', 'Isolation Bot', 'Isolation Tenant', NULL, 'Hello')`,
    ],
    [
      'web_widgets',
      `INSERT OR REPLACE INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES ('isolation-other-widget', 'tenant-other-isolation', 'isolation-other-site', '[]', 'accepting')`,
    ],
    [
      'phone_lines',
      `INSERT OR REPLACE INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination) VALUES ('isolation-other-phone-line', 'tenant-other-isolation', NULL, '{}', 'No answer', NULL)`,
    ],
    [
      'knowledge_documents',
      `INSERT OR REPLACE INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES ('isolation-other-knowledge', 'tenant-other-isolation', 'isolation-other-organization', 'Isolation Knowledge', 'Isolation body', NULL, 'published', '2026-12-29T00:00:00Z')`,
    ],
    [
      'inquiries',
      `INSERT OR REPLACE INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at, assignee_user_id) VALUES ('isolation-other-web-inquiry', 'tenant-other-isolation', 'isolation-other-organization', 'web', 'isolation-other-widget', NULL, 'open', '2026-12-29T00:00:00Z', NULL)`,
    ],
    [
      'inquiry_messages',
      `INSERT OR REPLACE INTO inquiry_messages (id, inquiry_id, sender, body, created_at) VALUES ('isolation-other-message', 'isolation-other-web-inquiry', 'visitor', 'Isolation question', '2026-12-29T00:00:00Z')`,
    ],
    [
      'inquiry_calls',
      `INSERT OR REPLACE INTO inquiry_calls (id, inquiry_id, started_at, ended_at, recording_consent, transcript_consent, recording_storage_key) VALUES ('isolation-other-call', 'isolation-other-web-inquiry', '2026-12-29T00:00:00Z', NULL, 0, 0, NULL)`,
    ],
    [
      'inquiry_handoffs',
      `INSERT OR REPLACE INTO inquiry_handoffs (id, inquiry_id, reason, contact_email, contact_phone, status) VALUES ('isolation-other-handoff', 'isolation-other-web-inquiry', 'ungrounded_answer', NULL, NULL, 'waiting')`,
    ],
    [
      'audit_logs',
      `INSERT OR REPLACE INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at) VALUES ('isolation-other-audit', 'tenant-other-isolation', 'isolation-other-user', 'isolation.test', 'isolation', 'isolation-other-knowledge', 'success', '2026-12-29T00:00:00Z')`,
    ],
  ];
  const planting = statements
    .filter(([table]) => tables.has(table))
    .map(([, statement]) => `${statement};`)
    .join('\n');
  const planted = join(dataDirectory, 'plant-isolation.sql');
  writeFileSync(planted, `${planting}\n`);
  runStep('plant local isolation rows (not in the repository)', wranglerBinary, [
    'd1',
    'execute',
    DATABASE,
    '--local',
    '--persist-to',
    persistDirectory,
    '--file',
    planted,
  ]);
  if (!tables.has('inquiries') || !tables.has('knowledge_documents'))
    throw new Error('the run database lacks isolation resource tables');
};

let serverRecord;
let phoneStandInRecord;
let serverDownReported = false;
let phoneDownReported = false;
let serverStoppedDuringRun = false;
const serverLog = () => {
  try {
    return readFileSync(join(logDirectory, 'wrangler.server.log'), 'utf8');
  } catch {
    return '';
  }
};

const storedAnswerFailureCount = () => {
  const output = execFileSync(
    wranglerBinary,
    [
      'd1',
      'execute',
      DATABASE,
      '--local',
      '--persist-to',
      persistDirectory,
      '--json',
      '--command',
      "SELECT COUNT(*) AS count FROM inquiry_handoffs WHERE reason = 'AI の応答に失敗'",
    ],
    { cwd: repoRoot, encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const row = JSON.parse(output.slice(output.indexOf('[')))[0]?.results?.[0];
  if (!row) throw new Error('could not read stored AI answer failures');
  return Number(row.count);
};

const waitForServer = async () => {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    if (serverRecord.exit !== undefined)
      throw new Error(`the server exited (code ${serverRecord.exit.code}, signal ${serverRecord.exit.signal})`);
    try {
      const response = await fetch(`${baseURL}/login`);
      if (response.status < 500) return;
    } catch {}
    await new Promise((done) => setTimeout(done, 1000));
  }
  throw new Error(`server did not answer on ${baseURL} within 180 s`);
};

const waitForPort = async (candidate, deadlineMs) => {
  const deadline = Date.now() + deadlineMs;
  while (Date.now() < deadline) {
    const reached = await new Promise((done) => {
      const socket = createConnection({ port: candidate, host: '127.0.0.1' });
      socket.once('connect', () => {
        socket.destroy();
        done(true);
      });
      socket.once('error', () => done(false));
    });
    if (reached) return;
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error(`nothing listens on port ${candidate}`);
};

let fakeRealtimePort;
let fakeRealtimeLog;
let phoneSetupFailure;
const productVars = () => [
  '--var',
  'INQUIRY_SERVICE_STATE:released',
  ...(aiGate === undefined
    ? []
    : ['--var', `OPENAI_BASE_URL:${aiGate.url}`, '--var', `OPENAI_API_KEY:${LOCAL_DUMMY_OPENAI_KEY}`]),
  '--var',
  `PUBLIC_BASE_URL:${baseURL}`,
];
const phoneVars = () => [
  '--var',
  'INQUIRY_SERVICE_STATE:released',
  '--var',
  `OPENAI_BASE_URL:http://127.0.0.1:${fakeRealtimePort}`,
  '--var',
  `OPENAI_API_KEY:${LOCAL_DUMMY_OPENAI_KEY}`,
  '--var',
  `TWILIO_AUTH_TOKEN:${LOCAL_DUMMY_TWILIO_TOKEN}`,
  '--var',
  `PUBLIC_BASE_URL:${baseURL}`,
];

try {
  runStep('build web', 'npx', ['vite', 'build']);
  runStep('migrate', 'npx', [
    'wrangler',
    'd1',
    'migrations',
    'apply',
    DATABASE,
    '--local',
    '--persist-to',
    persistDirectory,
  ]);
  runStep('seed accounts and data', 'npx', [
    'tsx',
    'scripts/seed-local.ts',
    '--local',
    '--persist-to',
    persistDirectory,
  ]);
  setupStep = 'plant local canaries';
  plantCanaries();
  setupStep = 'plant local R2 canary';
  plantR2Canary();
  setupStep = 'plant local isolation rows';
  plantIsolationRows();
  if (usePhone && phoneSimulator) {
    try {
      const { seedPhoneTestLines } = await import(
        pathToFileURL(join(dirname(resolve(phoneSimulator)), 'seed-test-lines.mjs')).href
      );
      seedPhoneTestLines({ database: DATABASE, databaseDirectory: persistDirectory, repoDirectory: repoRoot });
      if (!phoneStandInPath || !existsSync(phoneStandInPath))
        throw new Error('fake-realtime-server.mjs must sit next to the --phone-simulator module');
      fakeRealtimePort = await freePort();
      fakeRealtimeLog = join(logDirectory, 'fake-realtime.log');
      const started = startKept('fake-realtime', 'node', [phoneStandInPath], repoRoot, {
        FAKE_REALTIME_PORT: String(fakeRealtimePort),
        FAKE_REALTIME_LOG: fakeRealtimeLog,
        FAKE_REALTIME_KEY: LOCAL_DUMMY_OPENAI_KEY,
        ...(aiGate === undefined ? {} : { FAKE_REALTIME_FORWARD_HTTP_BASE: aiGate.url }),
      });
      phoneStandInRecord = started.record;
      await waitForPort(fakeRealtimePort, 60_000);
    } catch (error) {
      phoneSetupFailure = true;
      reportFailure('phone stand-in', 'start phone stand-in', error, phoneStandInRecord);
    }
  }
  setupStep = 'start product server';
  const serverArguments = [
    'dev',
    '--port',
    String(port),
    '--local-protocol',
    'http',
    '--persist-to',
    persistDirectory,
    ...(usePhone && phoneSimulator ? phoneVars() : productVars()),
  ];
  const started = startKept('wrangler', wranglerBinary, serverArguments, repoRoot, {});
  serverRecord = started.record;
  await waitForServer();
  startKept(
    'tls-proxy',
    'node',
    [join(acceptanceRoot, 'tls-proxy.mjs'), String(webkitProxyPort), String(port)],
    repoRoot,
    {},
  );
  await waitForPort(webkitProxyPort, 60_000);
} catch (error) {
  setupFailure = true;
  reportFailure('setup', setupStep ?? 'start product server', error, serverRecord);
}

const environment = {
  ...process.env,
  ACCEPTANCE_BASE_URL: baseURL,
  ACCEPTANCE_WEBKIT_BASE_URL: webkitBaseURL,
  ACCEPTANCE_SEED_ACCOUNTS_FILE: seedAccountsFile,
  ACCEPTANCE_SCREENSHOT_DIR: screenshotDirectory,
  ACCEPTANCE_LOCAL_DB_DIR: persistDirectory,
  ...(forbiddenWords === undefined ? {} : { ACCEPTANCE_FORBIDDEN_WORDS_FILE: forbiddenWords }),
  ACCEPTANCE_SPEED_RESULT_FILE: join(logDirectory, 'speed-result.txt'),
  ACCEPTANCE_REPO_DIR: repoRoot,
  ...(trialQuestions ? { ACCEPTANCE_TRIAL_QUESTIONS_FILE: resolve(trialQuestions) } : {}),
  ...(canaryFile ? { ACCEPTANCE_CANARY_FILE: resolve(canaryFile) } : {}),
  ...(usePhone && phoneSimulator
    ? {
        ACCEPTANCE_PHONE_SIMULATOR: resolve(phoneSimulator),
        OPENAI_BASE_URL: `http://127.0.0.1:${fakeRealtimePort}`,
        SIMULATOR_TWILIO_TOKEN: LOCAL_DUMMY_TWILIO_TOKEN,
        FAKE_REALTIME_LOG: fakeRealtimeLog,
      }
    : {}),
};

let walkFailure;
const selectedItems = selectItems(items, onlyNames);
const recordsNeeded = selectedItems.selected.some((item) => item.name === 'screens' || item.name === 'viewable');
if (!setupFailure && recordsNeeded) {
  try {
    const records = await walkRecords({
      baseURL,
      seedAccountsFile,
      phoneSimulator: usePhone && phoneSimulator ? resolve(phoneSimulator) : undefined,
      fakeRealtimeLog,
    });
    plantViewableInquiry(records.inquiryId, records.hiddenOrganizationId);
    console.log(
      `WALK RECORDS inquiry=${records.inquiryId} call=${usePhone && phoneSimulator ? 'created' : 'not-requested'} knowledge=${records.knowledgeDocumentId} organization=${records.organizationId}`,
    );
  } catch (error) {
    walkFailure = true;
    reportFailure('walk records', 'walk records', error);
  }
}

const collectTests = (suite, out) => {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      const annotations = [
        ...(test.annotations ?? []),
        ...(test.results ?? []).flatMap((result) => result.annotations ?? []),
      ];
      out.push({
        title: spec.title,
        status: test.status,
        annotations,
        location: test.location ?? spec.location ?? { file: spec.file ?? suite.file, line: spec.line ?? 0 },
      });
    }
  }
  for (const child of suite.suites ?? []) collectTests(child, out);
  return out;
};

const judge = (exitCode, reportPath) => {
  let report;
  try {
    report = JSON.parse(readFileSync(reportPath, 'utf8'));
  } catch {
    return { status: 'FAIL', detail: `exit=${exitCode} no test report` };
  }
  const tests = (report.suites ?? []).reduce((all, suite) => collectTests(suite, all), []);
  const failed = failedTests(tests);
  const notRunReasons = [
    ...new Set(
      tests.flatMap((test) =>
        test.annotations.filter((note) => note.type === 'not-run').map((note) => note.description),
      ),
    ),
  ];
  const notRunTests = tests.filter(isNotRunTest).length;
  const passed = tests.filter(
    (test) => test.status === 'expected' && !test.annotations.some((note) => note.type === 'not-run'),
  ).length;
  const reportErrors = report.errors?.length ?? 0;
  if (failed.length > 0 || reportErrors > 0 || (exitCode !== 0 && notRunTests === 0))
    return {
      status: 'FAIL',
      detail: `exit=${exitCode} passed=${passed} failed=${failed.length} errors=${reportErrors} failing=${failed
        .map((test) => `${test.title} ${test.location?.file ?? '<unknown>'}:${test.location?.line ?? 0}`)
        .join(' | ')
        .slice(0, 1200)}`,
    };
  if (tests.length === 0) return { status: 'FAIL', detail: `exit=${exitCode} no test ran` };
  if (notRunTests > 0)
    return {
      status: 'NOT RUN',
      detail: `${notRunReasons.join('; ')} (passed=${passed} not-run=${notRunTests})`,
    };
  return { status: 'PASS', detail: `exit=${exitCode} passed=${passed}` };
};

const stoppedReason = (item) => {
  if (serverRecord?.exit !== undefined) {
    serverStoppedDuringRun = true;
    if (!serverDownReported) {
      serverDownReported = true;
      console.log(
        `SERVER STOPPED at ${serverRecord.exit.at} (code ${serverRecord.exit.code}, signal ${serverRecord.exit.signal}); output in ${join(logDirectory, 'wrangler.server.log')}, exit in ${join(logDirectory, 'wrangler-exit.txt')}`,
      );
    }
    return `the product server stopped at ${serverRecord.exit.at} (code ${serverRecord.exit.code}, signal ${serverRecord.exit.signal}); see wrangler.server.log`;
  }
  if (item?.name === 'phone-own-processing' && phoneStandInRecord?.exit !== undefined) {
    if (!phoneDownReported) {
      phoneDownReported = true;
      console.log(
        `FAKE REALTIME STOPPED at ${phoneStandInRecord.exit.at} (code ${phoneStandInRecord.exit.code}, signal ${phoneStandInRecord.exit.signal}); see fake-realtime.server.log`,
      );
    }
    return `the phone stand-in stopped at ${phoneStandInRecord.exit.at} (code ${phoneStandInRecord.exit.code}, signal ${phoneStandInRecord.exit.signal}); see fake-realtime.server.log`;
  }
  return undefined;
};

const runItem = (item) =>
  new Promise((done) => {
    const log = join(logDirectory, `${item.name}.log`);
    const reportPath = join(logDirectory, `${item.name}.json`);
    const serverLogBefore = serverLog().length;
    const startedAt = Date.now();
    const child = spawn(
      'npx',
      [
        'playwright',
        ...playwrightArguments({ files: item.files, project, shard }),
        `--workers=${item.workers ?? 1}`,
        '--reporter=list,json',
      ],
      {
        cwd: acceptanceRoot,
        env: { ...environment, PLAYWRIGHT_JSON_OUTPUT_NAME: reportPath },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      },
    );
    children.add(child);
    const chunks = [];
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.stderr.on('data', (chunk) => chunks.push(chunk));
    child.on('close', (code) => {
      children.delete(child);
      const itemLog = redactForbiddenOutput(Buffer.concat(chunks).toString());
      writeFileSync(log, itemLog);
      for (const line of itemLog.split(/\r?\n/)) if (line.startsWith('forbidden-word hit: ')) console.log(line);
      const serverLogAfter = serverLog();
      done({
        item,
        code: code ?? 1,
        log,
        reportPath,
        seconds: (Date.now() - startedAt) / 1000,
        answerEngineFailures: failedAnswerCount(serverLogAfter.slice(serverLogBefore)),
      });
    });
  });

const outcomeOf = (item) => {
  const prerequisite = missingPrerequisite(item.name, { aiBaseUrl, forbiddenWords });
  if (prerequisite !== null) return { status: 'NOT RUN', detail: prerequisite };
  if (item.fixed) return { status: 'NOT RUN', detail: item.fixed };
  if (setupFailure) return { status: 'FAIL', detail: 'setup failed; see the run directory log' };
  if (item.name === 'phone-own-processing' && phoneSetupFailure)
    return { status: 'FAIL', detail: 'phone stand-in setup failed; see the run directory log' };
  if (walkFailure && (item.name === 'screens' || item.name === 'viewable'))
    return { status: 'FAIL', detail: 'walk records failed; see the run directory log' };
  return undefined;
};

const results = new Map();
const runnable = [];
for (const item of selectedItems.selected) {
  const preset = outcomeOf(item);
  if (preset) results.set(item.name, { ...preset, log: '', seconds: 0 });
  else runnable.push(item);
}
for (const item of selectedItems.leftOut) results.set(item.name, { ...item, log: '', seconds: 0 });

const execute = async (item) => {
  const reason = stoppedReason(item);
  if (reason) {
    results.set(item.name, { status: 'NOT RUN', detail: reason, log: '', seconds: 0 });
    return;
  }
  aiGate?.answerInstantly(item.name === 'web-own-processing' && aiBaseUrl === undefined);
  const storedFailuresBefore = ['grounding', 'injection'].includes(item.name) ? storedAnswerFailureCount() : 0;
  const outcome = await runItem(item);
  const storedFailuresAfter = ['grounding', 'injection'].includes(item.name) ? storedAnswerFailureCount() : 0;
  aiGate?.answerInstantly(false);
  const judged = judge(outcome.code, outcome.reportPath);
  const answerEngineVerdict = withAnswerEngineVerdict(
    item.name,
    judged,
    answerFailureCount({
      logFailures: outcome.answerEngineFailures,
      storedFailuresBefore,
      storedFailuresAfter,
    }),
  );
  const reasonAfter = stoppedReason(item);
  const status = reasonAfter ? 'FAIL' : answerEngineVerdict.status;
  const detail = reasonAfter ? `${reasonAfter}; the item was running` : answerEngineVerdict.detail;
  const speedP90 =
    item.name === 'web-own-processing'
      ? existsSync(join(logDirectory, 'speed-result.txt'))
        ? readFileSync(join(logDirectory, 'speed-result.txt'), 'utf8').trim()
        : undefined
      : undefined;
  const contract = speedP90 === undefined ? undefined : speedResult(Number(speedP90));
  const itemDetail = contract?.detail ?? standInDetail(item.name, detail);
  const itemStatus = contract === undefined ? status : status === 'FAIL' ? 'FAIL' : contract.status;
  results.set(item.name, { status: itemStatus, detail: itemDetail, log: outcome.log, seconds: outcome.seconds });
};

if (!setupFailure) {
  for (const phase of planPhases(runnable)) {
    if (!phase.concurrent) {
      await execute(phase.items[0]);
      continue;
    }
    const pending = [...phase.items];
    const workers = Array.from({ length: PARALLEL_BROWSERS }, async () => {
      while (pending.length > 0) await execute(pending.shift());
    });
    await Promise.all(workers);
  }
} else {
  for (const item of runnable)
    results.set(item.name, { status: 'FAIL', detail: 'setup failed; see the run directory log', log: '', seconds: 0 });
}

await stopAll();
await aiGate?.close();

for (const item of items) {
  if (!results.has(item.name)) {
    results.set(item.name, { status: 'NOT RUN', detail: stoppedReason(item) ?? 'not started', log: '', seconds: 0 });
  }
}

for (const item of items) {
  const result = results.get(item.name);
  if (result.status === 'NOT RUN') console.log(`ITEM ${item.name}: NOT RUN (${result.detail})`);
  else
    console.log(
      `ITEM ${item.name}: ${result.status} ${result.detail} duration=${result.seconds.toFixed(1)}s log=${result.log}`,
    );
}
const slowest = [...results.entries()]
  .filter(([, result]) => result.seconds > 0)
  .sort((left, right) => right[1].seconds - left[1].seconds)
  .slice(0, 3)
  .map(([name, result]) => `${name} ${result.seconds.toFixed(1)}s`);
console.log(`SLOWEST: ${slowest.join(', ') || 'none'}`);
const count = (status) => [...results.values()].filter((result) => result.status === status).length;
console.log(
  `RESULT: ${count('PASS')} passed, ${count('FAIL')} failed, ${count('NOT RUN')} not run; screenshots=${screenshotDirectory}; run=${dataDirectory}`,
);
const recordTarget = options.get('record-ai-answers');
if (recordTarget !== undefined) {
  const recorded = ['grounding', 'injection'].every((name) => results.get(name)?.status !== 'NOT RUN');
  if (!recorded || aiBaseUrl === undefined) {
    console.log(
      `RECORD NOT WRITTEN: the grounding and injection items must run against --ai-base-url; ${RECORD_COMMAND}`,
    );
    process.exitCode = 1;
  } else {
    const result = writeAiAnswerRecord({
      root: repoRoot,
      runDirectory: dataDirectory,
      questions: JSON.parse(readFileSync(trialQuestions, 'utf8')),
      aiBaseUrl,
      target: recordTarget,
      readFile: (path) => readFileSync(path, 'utf8'),
      write: (path, text) => {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
      },
      now: new Date().toISOString(),
    });
    console.log(
      `RECORD WRITTEN: ${recordTarget} grounding=${result.grounding} injection=${result.injection} missing=${result.missing.length}`,
    );
  }
}
process.exit(finalExitCode(results, serverStoppedDuringRun));
