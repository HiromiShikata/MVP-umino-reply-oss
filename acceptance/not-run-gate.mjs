import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const notRunItemNames = (logText) =>
  logText
    .split('\n')
    .map((line) => /^ITEM (\S+): NOT RUN(?! \(not selected by --only\))/.exec(line))
    .filter((match) => match !== null)
    .map((match) => match[1]);

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const names = notRunItemNames(readFileSync(process.argv[2], 'utf8'));
  for (const name of names) {
    console.error(`::error::the pre-publication item ${name} is NOT RUN in this run; NOT RUN is not a pass`);
  }
  process.exitCode = names.length > 0 ? 1 : 0;
}
