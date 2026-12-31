import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export type ForbiddenWordHit = {
  readonly location: string;
  readonly wordNumber: number;
};

export type ScannedLine = {
  readonly location: string;
  readonly text: string;
};

export const parseForbiddenWords = (list: string): string[] =>
  list
    .split(/\r?\n/)
    .map((word) => word.trim())
    .filter((word) => word.length > 0);

export const scanLines = (lines: readonly ScannedLine[], words: readonly string[]): ForbiddenWordHit[] => {
  const hits: ForbiddenWordHit[] = [];
  for (const line of lines) {
    const haystack = line.text.toLowerCase();
    words.forEach((word, index) => {
      if (haystack.includes(word.toLowerCase())) hits.push({ location: line.location, wordNumber: index + 1 });
    });
  }
  return hits;
};

export const addedLinesOfDiff = (diff: string): ScannedLine[] => {
  const lines: ScannedLine[] = [];
  let file = '(unknown file)';
  let newLine = 0;
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('+++ ')) {
      file = raw === '+++ /dev/null' ? '(deleted file)' : raw.replace(/^\+\+\+ b\//, '');
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) {
      newLine = Number(hunk[1]);
      continue;
    }
    if (raw.startsWith('+') && !raw.startsWith('+++')) {
      lines.push({ location: `${file} line ${newLine}`, text: raw.slice(1) });
      newLine += 1;
    }
  }
  return lines;
};

export const commitMessageLines = (log: string): ScannedLine[] => {
  const lines: ScannedLine[] = [];
  for (const entry of log.split('\u001e')) {
    const newlineAt = entry.indexOf('\n');
    if (newlineAt === -1) continue;
    const sha = entry.slice(0, newlineAt).trim().slice(0, 12);
    entry
      .slice(newlineAt + 1)
      .split('\n')
      .forEach((text, index) => {
        lines.push({ location: `commit ${sha} message line ${index + 1}`, text });
      });
  }
  return lines;
};

const git = (args: string[]): string => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });

const linesOfText = (text: string, location: string): ScannedLine[] =>
  text.split('\n').map((line, index) => ({ location: `${location} line ${index + 1}`, text: line }));

const historyLines = (log: string): ScannedLine[] => {
  const lines: ScannedLine[] = [];
  for (const record of log.split('\u001e')) {
    if (!record) continue;
    const patchStart = record.indexOf('\u001f');
    if (patchStart === -1) continue;
    const metadata = record.slice(0, patchStart);
    const newlineAt = metadata.indexOf('\n');
    if (newlineAt === -1) continue;
    const sha = metadata.slice(0, newlineAt).trim().slice(0, 12);
    const message = metadata.slice(newlineAt + 1);
    lines.push(...commitMessageLines(`\u001e${sha}\n${message}`));
    const patch = record.slice(patchStart + 1);
    for (const raw of patch.split('\n')) {
      if (raw.startsWith('diff --git ')) {
        lines.push({ location: `commit ${sha} ${raw}`, text: raw });
      }
    }
    lines.push(
      ...addedLinesOfDiff(patch).map((line) => ({
        location: `commit ${sha} ${line.location}`,
        text: line.text,
      })),
    );
  }
  return lines;
};

const relativePath = (root: string, file: string): string => relative(root, file).split(sep).join('/');

const filesUnder = (directory: string): string[] => {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...filesUnder(file));
    else if (entry.isFile() || entry.isSymbolicLink()) files.push(file);
  }
  return files;
};

const fileLines = (root: string, file: string, location: string): ScannedLine[] => [
  { location, text: relativePath(root, file) },
  ...linesOfText(readFileSync(file, 'utf8'), location),
];

const maskLocation = (location: string, words: readonly string[]): string => {
  let masked = location;
  for (const word of words) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    masked = masked.replace(new RegExp(escaped, 'gi'), '[masked]');
  }
  return masked;
};

const main = (): void => {
  const words = parseForbiddenWords(process.env.FORBIDDEN_WORDS ?? '');
  if (words.length === 0) {
    console.error('FORBIDDEN_WORDS is empty or unset; the check fails closed.');
    process.exitCode = 1;
    return;
  }
  let history: string;
  try {
    if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') {
      console.error('shallow repositories are not supported; the check fails closed.');
      process.exitCode = 1;
      return;
    }
    history = git([
      'log',
      '--format=%x1e%H%n%B%x1f',
      '--patch',
      '--unified=0',
      '--no-color',
      '--no-ext-diff',
      '--full-history',
      'HEAD',
    ]);
  } catch {
    console.error('unable to read the complete repository history; the check fails closed.');
    process.exitCode = 1;
    return;
  }
  const root = resolve('.');
  const lines = historyLines(history);
  try {
    const trackedFiles = git(['ls-files', '-z'])
      .split('\0')
      .filter((file) => file.length > 0);
    for (const file of trackedFiles) {
      const absoluteFile = resolve(root, file);
      lines.push(...fileLines(root, absoluteFile, `tracked file ${file}`));
    }
    for (const directory of process.argv.slice(2)) {
      const absoluteDirectory = resolve(root, directory);
      const stat = lstatSync(absoluteDirectory);
      if (!stat.isDirectory()) throw new Error('not a directory');
      for (const file of filesUnder(absoluteDirectory)) {
        lines.push(...fileLines(root, file, `public output file ${relativePath(root, file)}`));
      }
    }
  } catch {
    console.error('unable to read a tracked file or public output directory; the check fails closed.');
    process.exitCode = 1;
    return;
  }
  const hits = scanLines(lines, words);
  for (const hit of hits) {
    console.error(`forbidden word #${hit.wordNumber} found at ${maskLocation(hit.location, words)}`);
  }
  if (hits.length > 0) {
    process.exitCode = 1;
    return;
  }
  console.log('forbidden words check passed');
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
