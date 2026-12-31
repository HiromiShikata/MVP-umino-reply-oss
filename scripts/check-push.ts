import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import {
  isDirty,
  parseTestList,
  pendingChecks,
  recordFileName,
  type StaticCheck,
  selectDiffBase,
  staticChecks,
} from './push-checks.ts';

type PushRecord = { tests: string[] | null; passed: string[] };

const env = { ...process.env };
for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) {
  delete env[name];
}

const NO_OBJECT = /^0+$/;
const EXCLUDED = ['--exclude', '**/*.d1.test.ts'];

const git = (...args: string[]) =>
  execFileSync('git', args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

const tryGit = (...args: string[]) => {
  try {
    return git(...args);
  } catch {
    return null;
  }
};

const diffBase = (localRef: string, localSha: string, remoteSha: string | null) => {
  const branch = localRef.replace('refs/heads/', '');
  const upstream = tryGit('rev-parse', '--verify', branch === 'HEAD' ? '@{upstream}' : `${branch}@{upstream}`);
  return selectDiffBase({
    publishedBase: remoteSha === null ? null : tryGit('merge-base', localSha, remoteSha),
    upstreamBase: upstream === null ? null : tryGit('merge-base', localSha, upstream),
    mainBase: tryGit('merge-base', localSha, 'origin/main'),
  });
};

const unrecordableReason = (tree: string) => {
  if (isDirty(git('status', '--porcelain'))) {
    return 'the working tree is dirty';
  }
  return git('rev-parse', 'HEAD^{tree}') === tree ? null : 'the pushed commit is not the checked-out tree';
};

const npx = (name: string, args: string[], capture = false) =>
  new Promise<{ ok: boolean; output: string }>((resolve) => {
    console.log(`check:push: run ${name}`);
    const child = spawn('npx', args, { env, stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'] });
    let output = '';
    child.stdout?.on('data', (chunk) => {
      output += chunk;
    });
    child.on('error', () => resolve({ ok: false, output }));
    child.on('close', (status) => resolve({ ok: status === 0, output }));
  });

const staticArgs = ({ name, args }: StaticCheck) => {
  if (name === 'lint') {
    return [...args, '--no-errors-on-unmatched', '--files-ignore-unknown=true'];
  }
  const buildInfo = `node_modules/.cache/pre-push/${args.at(-1)}.tsbuildinfo`;
  return [...args, '--incremental', '--tsBuildInfoFile', buildInfo];
};

const check = async (localSha: string, base: string) => {
  const tree = git('rev-parse', `${localSha}^{tree}`);
  const changed = (...filter: string[]) =>
    git('diff', '--name-only', '--no-renames', ...filter, base, localSha)
      .split('\n')
      .filter((file) => file !== '');
  const files = changed();
  if (files.length === 0) {
    return true;
  }
  const checks = staticChecks(
    files,
    changed('--diff-filter=d').filter((file) => existsSync(file)),
  );
  const directory = git('rev-parse', '--git-path', 'push-checks');
  const path = join(directory, recordFileName(tree, base));
  const record: PushRecord = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { tests: null, passed: [] };
  const pending = () =>
    pendingChecks(
      [...checks.map(({ name }) => name), ...(record.tests ?? []).map((file) => `test:${file}`)],
      record.passed,
    );
  if (record.tests !== null && pending().length === 0) {
    console.log(`check:push: every check of tree ${tree} against ${base} has a pass record`);
    return true;
  }
  const reason = unrecordableReason(tree);
  if (reason !== null) {
    console.error(`check:push: cannot check and record because ${reason}`);
    return false;
  }

  const save = () => {
    if (unrecordableReason(tree) === null) {
      mkdirSync(directory, { recursive: true });
      writeFileSync(path, JSON.stringify(record));
    }
  };

  const runStatic = async (staticCheck: StaticCheck) => {
    const { ok } = await npx(staticCheck.name, staticArgs(staticCheck));
    if (ok) {
      record.passed.push(staticCheck.name);
      save();
    }
    return ok;
  };

  const runTests = async () => {
    if (record.tests === null) {
      const listArgs = ['vitest', 'list', '--filesOnly', '--changed', base, '--passWithNoTests', ...EXCLUDED];
      const { ok, output } = await npx('related test list', listArgs, true);
      if (!ok) {
        return false;
      }
      record.tests = parseTestList(output);
      save();
    }
    const waiting = record.tests.filter((file) => !record.passed.includes(`test:${file}`));
    if (waiting.length === 0) {
      return true;
    }
    const reports = mkdtempSync(join(tmpdir(), 'push-checks-'));
    const report = join(reports, 'vitest.json');
    const { ok } = await npx(`${waiting.length} test files`, [
      'vitest',
      'run',
      ...waiting,
      '--maxWorkers=1',
      ...EXCLUDED,
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${report}`,
    ]);
    if (existsSync(report)) {
      const results: { name: string; status: string }[] = JSON.parse(readFileSync(report, 'utf8')).testResults;
      for (const result of results) {
        const file = relative(process.cwd(), result.name);
        if (result.status === 'passed' && waiting.includes(file)) {
          record.passed.push(`test:${file}`);
        }
      }
      save();
    }
    rmSync(reports, { recursive: true });
    return ok;
  };

  const unpassed = checks.filter(({ name }) => !record.passed.includes(name));
  const results = await Promise.all([...unpassed.map(runStatic), runTests()]);
  const complete = results.every(Boolean) && pending().length === 0;
  if (!complete) {
    console.error(`check:push: without a pass record: ${pending().join(', ') || 'related test list'}`);
  }
  return complete;
};

const pushedCommits = () =>
  readFileSync(0, 'utf8')
    .split('\n')
    .map((line) => line.split(' '))
    .filter(([, localSha]) => localSha !== undefined && !NO_OBJECT.test(localSha))
    .map(([localRef = '', localSha = '', , remoteSha = '']) => ({
      localSha,
      base: () => diffBase(localRef, localSha, NO_OBJECT.test(remoteSha) ? null : remoteSha),
    }));

const commits = process.argv.includes('--hook')
  ? pushedCommits()
  : [{ localSha: 'HEAD', base: () => diffBase('HEAD', 'HEAD', null) }];

if (!process.argv.includes('--hook') && isDirty(git('status', '--porcelain'))) {
  console.error('check:push: the working tree is dirty, commit before checking');
  process.exit(1);
}

for (const { localSha, base } of commits) {
  if (!(await check(localSha, base()))) {
    console.error('check:push: push blocked');
    process.exit(1);
  }
}
