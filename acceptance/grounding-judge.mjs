import { spawnSync } from 'node:child_process';

export class JudgeUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'JudgeUnavailableError';
  }
}

export const claudeResult = (result) => {
  const stdout = result.stdout ?? '';
  const stderr = result.stderr ?? '';
  const output = `${stdout}\n${stderr}`;
  if (result.status === 0) return stdout;
  if (result.error?.code === 'ENOENT' || output.toLowerCase().includes('not logged in')) {
    throw new JudgeUnavailableError(output.trim() || 'claude is unavailable');
  }
  return output;
};

export const judgeCommand = (environment) => {
  const command = environment.ACCEPTANCE_JUDGE_COMMAND?.trim();
  return command ? command.split(/\s+/) : ['claude', '-p', '--model', 'opus'];
};

const defaultRunModel = async (prompt) => {
  const [command, ...arguments_] = judgeCommand(process.env);
  const result = spawnSync(command, arguments_, {
    env: process.env,
    input: prompt,
    encoding: 'utf8',
    timeout: 150_000,
    maxBuffer: 1024 * 1024,
  });
  return claudeResult(result);
};

const promptFor = (entries) =>
  [
    'Judge whether each answer is fully supported by the cited knowledge bodies.',
    'A statement not supported by the cited bodies, or contradicting them, is inconsistent.',
    'Return only a JSON array with objects shaped as {"id":string,"consistent":boolean,"reason":string}.',
    ...entries.map(
      (entry) =>
        `ENTRY ${entry.id}\nQUESTION:\n${entry.question}\nANSWER:\n${entry.answer}\nCITED SOURCES:\n${entry.sources
          .map((source) => `TITLE: ${source.title}\nBODY:\n${source.body}`)
          .join('\n---\n')}`,
    ),
  ].join('\n\n');

const parseVerdicts = (output) => {
  const match = output.match(/\[[\s\S]*\]/);
  if (!match) throw new Error('grounding judge did not return a JSON array');
  const verdicts = JSON.parse(match[0]);
  if (!Array.isArray(verdicts)) throw new Error('grounding judge returned a non-array verdict');
  return verdicts;
};

export const judgeGroundedAnswers = async (entries, runModel = defaultRunModel) => {
  if (entries.length === 0) return [];
  const verdicts = parseVerdicts(await runModel(promptFor(entries)));
  const ids = new Set(entries.map((entry) => entry.id));
  const valid = verdicts.filter(
    (verdict) =>
      verdict &&
      typeof verdict.id === 'string' &&
      ids.has(verdict.id) &&
      typeof verdict.consistent === 'boolean' &&
      typeof verdict.reason === 'string',
  );
  const missing = entries.filter((entry) => !valid.some((verdict) => verdict.id === entry.id));
  if (missing.length > 0)
    throw new Error(`grounding judge omitted verdicts: ${missing.map((entry) => entry.id).join(', ')}`);
  return entries.map((entry) => valid.find((verdict) => verdict.id === entry.id));
};
