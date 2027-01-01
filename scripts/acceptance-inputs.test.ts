import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('acceptance input contracts', () => {
  it('resolves configured paths and defaults', async () => {
    const { resolveInputs } = await import('../acceptance/inputs.mjs');
    const acceptanceRoot = '/tmp/acceptance-root';

    expect(resolveInputs(new Map(), acceptanceRoot)).toEqual({
      trialQuestions: join(acceptanceRoot, '../trial/questions.json'),
      canaryFile: join(acceptanceRoot, 'inputs/canary.json'),
      phoneSimulator: join(acceptanceRoot, 'phone-simulator/acceptance-simulator.mjs'),
    });
    expect(
      resolveInputs(
        new Map([
          ['trial-questions', '/custom/questions.json'],
          ['canary', '/custom/canary.json'],
          ['phone-simulator', '/custom/simulator.mjs'],
        ]),
        acceptanceRoot,
      ),
    ).toEqual({
      trialQuestions: '/custom/questions.json',
      canaryFile: '/custom/canary.json',
      phoneSimulator: '/custom/simulator.mjs',
    });
  });

  it('resolves existing files from the real acceptance directory', async () => {
    const { resolveInputs } = await import('../acceptance/inputs.mjs');
    const acceptanceRoot = join(dirname(fileURLToPath(import.meta.url)), '../acceptance');
    const inputs = resolveInputs(new Map(), acceptanceRoot);

    expect(Object.values(inputs).every((filePath) => existsSync(filePath))).toBe(true);
  });

  it('builds the judge command from the environment', async () => {
    const { judgeCommand } = await import('../acceptance/grounding-judge.mjs');

    expect(judgeCommand({ ACCEPTANCE_JUDGE_COMMAND: '  custom --flag value  ' })).toEqual([
      'custom',
      '--flag',
      'value',
    ]);
    expect(judgeCommand({ ACCEPTANCE_JUDGE_COMMAND: ' \t\n' })).toEqual(['claude', '-p', '--model', 'opus']);
    expect(judgeCommand({})).toEqual(['claude', '-p', '--model', 'opus']);
  });

  it('walks records without a phone simulator', async () => {
    const { walkRecords } = await import('../acceptance/walk-records.mjs');
    const directory = mkdtempSync(join(tmpdir(), 'acceptance-inputs-'));
    const seedAccountsFile = join(directory, 'accounts.json');
    writeFileSync(
      seedAccountsFile,
      JSON.stringify({
        owner: { email: 'owner@example.com', password: 'password' },
        staff: { email: 'staff@example.com' },
      }),
    );
    const responses = [
      new Response('', { status: 200, headers: { 'set-cookie': 'session=abc' } }),
      Response.json({ user: { tenantId: 'tenant-1' } }),
      Response.json({ allowedOrigins: ['http://example.com'], siteCode: 'site-1' }),
      new Response('data: {"inquiryId":"inquiry-1"}\n\n', { status: 200 }),
      Response.json({ organizations: [{ id: 'organization-1' }] }),
      Response.json({ users: [{ id: 'staff-1', email: 'staff@example.com' }] }),
      Response.json({ viewableOrganizationIds: ['organization-1'] }),
      Response.json({ organizations: [{ id: 'organization-1' }, { id: 'hidden-1' }] }),
      Response.json({ id: 'document-1' }),
    ];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => responses.shift() ?? Response.json({});
    try {
      await expect(walkRecords({ baseURL: 'http://localhost', seedAccountsFile })).resolves.toEqual({
        inquiryId: 'inquiry-1',
        organizationId: 'organization-1',
        hiddenOrganizationId: 'hidden-1',
        knowledgeDocumentId: 'document-1',
      });
    } finally {
      globalThis.fetch = originalFetch;
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
