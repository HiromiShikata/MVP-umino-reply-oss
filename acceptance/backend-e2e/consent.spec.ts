import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import {
  apiContext,
  markNotRun,
  notRunIfNotImplemented,
  requiredEnvironment,
  seedAccount,
  signIn,
  tenantList,
} from '../helpers';
import { queryLocalDatabase } from '../local-database';

const loadSimulator = async () => {
  const simulatorPath = process.env.ACCEPTANCE_PHONE_SIMULATOR;
  if (!simulatorPath) throw new Error('ACCEPTANCE_PHONE_SIMULATOR is required');
  const loaded = (await import(pathToFileURL(simulatorPath).href)) as {
    simulator?: { place: (scenario: unknown) => Promise<{ recordingStored: boolean; transcriptStored: boolean }> };
  };
  if (!loaded.simulator) throw new Error('the phone simulator module must export `simulator`');
  return loaded.simulator;
};

test('consent stores recording and transcript only when each is accepted', async () => {
  const simulator = await loadSimulator();
  const accepted = await simulator.place({
    recordingConsent: 'accept',
    transcriptConsent: 'accept',
    questions: ['営業時間を教えてください。'],
  });
  const recordingRefused = await simulator.place({
    recordingConsent: 'refuse',
    transcriptConsent: 'accept',
    questions: ['営業時間を教えてください。'],
  });
  const bothRefused = await simulator.place({
    recordingConsent: 'refuse',
    transcriptConsent: 'refuse',
    questions: ['営業時間を教えてください。'],
  });
  expect(accepted).toMatchObject({ recordingStored: true, transcriptStored: true });
  expect(recordingRefused).toMatchObject({ recordingStored: false, transcriptStored: true });
  expect(bothRefused).toMatchObject({ recordingStored: false, transcriptStored: false });
});

const filesUnder = (directory: string): string[] => {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
};

const recordingObjects = (): string[] =>
  filesUnder(requiredEnvironment('ACCEPTANCE_LOCAL_DB_DIR')).filter((path) =>
    path.toLocaleLowerCase().includes('recordings'),
  );

test('a call refused for recording and transcription stores no content', async ({ baseURL }) => {
  const api = await apiContext(baseURL ?? 'http://localhost:8808');
  await signIn(api, await seedAccount('owner'));
  const tenant = (await tenantList(api))[0];
  if (!tenant) throw new Error('The product API returned no tenant for consent checks');
  const tenantId = tenant.id;
  const response = await api.get(`/api/v1/tenants/${tenantId}/calls`);
  notRunIfNotImplemented(response.status(), `GET /api/v1/tenants/:tenantId/calls`);
  expect(response.status()).toBe(200);
  const body = (await response.json()) as {
    calls: Array<{
      inquiryId: string;
      recordingConsent: boolean;
      transcriptConsent: boolean;
      content?: unknown;
      transcriptSegments?: unknown[];
    }>;
  };
  const refused = body.calls.filter((call) => !call.recordingConsent && !call.transcriptConsent);
  if (refused.length === 0) markNotRun('the seeded data has no call refused for recording and transcription');
  for (const call of refused) {
    expect(call.content).toBeUndefined();
    expect(call.transcriptSegments ?? []).toHaveLength(0);
    const recording = await api.get(`/api/v1/tenants/${tenantId}/calls/${call.inquiryId}/recording`);
    notRunIfNotImplemented(recording.status(), 'GET recording of a refused call');
    expect(recording.status()).toBe(404);
    const storedCall = queryLocalDatabase<{ recording_storage_key: string | null }>(
      `SELECT recording_storage_key FROM inquiry_calls WHERE inquiry_id = '${call.inquiryId}'`,
    );
    expect(storedCall[0]?.recording_storage_key ?? null).toBeNull();
    const transcriptRows = queryLocalDatabase<{ count: number }>(
      `SELECT COUNT(*) AS count FROM inquiry_call_transcript_segments segments JOIN inquiry_calls calls ON calls.id = segments.inquiry_call_id WHERE calls.inquiry_id = '${call.inquiryId}'`,
    );
    expect(Number(transcriptRows[0]?.count ?? 0)).toBe(0);
    const leakedObjects = recordingObjects().filter((path) => path.includes(call.inquiryId));
    expect(leakedObjects, `R2 objects for refused call ${call.inquiryId}`).toEqual([]);
    const transcriptObjects = filesUnder(requiredEnvironment('ACCEPTANCE_LOCAL_DB_DIR')).filter(
      (path) =>
        path.includes(call.inquiryId) && readFileSync(path).toString('utf8').toLocaleLowerCase().includes('transcript'),
    );
    expect(transcriptObjects, `stored transcript or content for refused call ${call.inquiryId}`).toEqual([]);
  }
  await api.dispose();
});
