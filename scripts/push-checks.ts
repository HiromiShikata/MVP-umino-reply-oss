export type StaticCheck = { name: string; args: string[] };

export type DiffBases = { publishedBase: string | null; upstreamBase: string | null; mainBase: string | null };

const NODE_PROJECT = 'tsconfig.json';
const WEB_PROJECT = 'tsconfig.web.json';

const touchedProjects = (files: string[]) => {
  const projects = new Set<string>();
  for (const file of files) {
    if (file === 'package.json' || file === 'package-lock.json' || /^src\/(contract|domain)\//.test(file)) {
      projects.add(NODE_PROJECT).add(WEB_PROJECT);
    } else if (file === WEB_PROJECT || /^web\/.*\.tsx?$/.test(file)) {
      projects.add(WEB_PROJECT);
    } else if (file === NODE_PROJECT || file === 'vitest.config.ts' || /^(src|scripts)\/.*\.ts$/.test(file)) {
      projects.add(NODE_PROJECT);
    }
  }
  return [NODE_PROJECT, WEB_PROJECT].filter((project) => projects.has(project));
};

export const staticChecks = (changedFiles: string[], presentFiles: string[]): StaticCheck[] => {
  const typechecks = touchedProjects(changedFiles).map((project) => ({
    name: `typecheck:${project}`,
    args: ['tsc', '--noEmit', '-p', project],
  }));
  const lint = presentFiles.length > 0 ? [{ name: 'lint', args: ['biome', 'check', ...presentFiles] }] : [];
  return [...typechecks, ...lint];
};

export const pendingChecks = (required: string[], passed: string[]) =>
  required.filter((name) => !passed.includes(name));

export const selectDiffBase = ({ publishedBase, upstreamBase, mainBase }: DiffBases) => {
  const base = publishedBase ?? upstreamBase ?? mainBase;
  if (base === null) {
    throw new Error('no diff base: fetch origin/main or set an upstream branch');
  }
  return base;
};

export const recordFileName = (tree: string, base: string) => `${tree}-${base}.json`;

export const isDirty = (porcelainStatus: string) => porcelainStatus.trim() !== '';

export const parseTestList = (output: string) => {
  const files = output
    .split('\n')
    .map((line) => line.replace(/^\[[^\]]*\]\s*/, '').trim())
    .filter((file) => /\.test\.tsx?$/.test(file) && !file.endsWith('.d1.test.ts'));
  return [...new Set(files)];
};
