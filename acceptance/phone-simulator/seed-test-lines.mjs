import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { closedLineHoursAt } from './closedLineHours.mjs';

const here = dirname(fileURLToPath(import.meta.url));

export const seedPhoneTestLines = ({ database, databaseDirectory, repoDirectory, nowMs = Date.now() }) => {
  const hours = closedLineHoursAt(nowMs);
  const seedDirectory = mkdtempSync(join(tmpdir(), 'phone-seed-'));
  const seedFile = join(seedDirectory, 'seed.sql');
  try {
    writeFileSync(
      seedFile,
      `${readFileSync(resolve(here, 'seed-phone-test-data.sql'), 'utf8')}\nUPDATE phone_lines SET business_hours_json = '${JSON.stringify(hours)}' WHERE id = 'phone-line-test-closed';\n`,
    );
    execFileSync(
      'npx',
      ['wrangler', 'd1', 'execute', database, '--local', '--persist-to', databaseDirectory, '--file', seedFile],
      { cwd: repoDirectory, encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'] },
    );
  } finally {
    rmSync(seedDirectory, { recursive: true, force: true });
  }
};
