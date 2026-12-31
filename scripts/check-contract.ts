import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findBreakingChanges } from '../src/contract/v1/breakingChanges';
import { API_V1_ENDPOINTS, type EndpointDefinition } from '../src/contract/v1/endpoints';

const CONTRACT_FILE = 'src/contract/v1/endpoints.ts';
const baseRef = process.argv[2] ?? 'origin/main';

const listed = execFileSync('git', ['ls-tree', '--name-only', baseRef, '--', CONTRACT_FILE], { encoding: 'utf8' });

if (listed.trim() === '') {
  console.log(`${baseRef} has no ${CONTRACT_FILE}; nothing to compare.`);
} else {
  const directory = mkdtempSync(join(tmpdir(), 'contract-'));
  try {
    const file = join(directory, 'endpoints.ts');
    writeFileSync(file, execFileSync('git', ['show', `${baseRef}:${CONTRACT_FILE}`]));
    const base = (await import(pathToFileURL(file).href)) as { API_V1_ENDPOINTS: readonly EndpointDefinition[] };
    const changes = findBreakingChanges(base.API_V1_ENDPOINTS, API_V1_ENDPOINTS);
    if (changes.length > 0) {
      console.error(`Breaking changes against ${baseRef}:\n${changes.join('\n')}`);
      process.exitCode = 1;
    } else {
      console.log(`No breaking change against ${baseRef}.`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
