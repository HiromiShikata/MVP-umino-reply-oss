import type { DatabaseSync } from 'node:sqlite';
import type {
  AnswerEngineEvent,
  AnswerEnginePort,
  AnswerEngineRequest,
} from '../../../../domain/usecase/adapter-interface/AnswerEnginePort';
import type { InquiryHandoffNotifier } from '../../../../domain/usecase/adapter-interface/InquiryHandoffNotifier';
import { webCryptoPasswordHasher } from '../../../crypto/WebCryptoPasswordHasher';
import { webCryptoRuntime } from '../../../crypto/WebCryptoRuntime';
import { nodeSqliteClient } from '../../../repository/sqlite/NodeSqliteClient';
import { createApp } from '../createApp';
import { createFixtureDatabase, TENANT_OTHER, TENANT_SAMPLE_KOBO } from './AppFixture';
import { createInMemoryRecordingFileStore } from './InMemoryRecordingFileStore';

export const WIDGET_SITE_CODE = 'sample-kobo-web';
export const OTHER_SITE_CODE = 'other-web';
export const ALLOWED_PARENT = 'https://sample-kobo.example.com';
export const OTHER_PARENT = 'https://other.example';

export const recordingEngine = (events: AnswerEngineEvent[]) => {
  const requests: AnswerEngineRequest[] = [];
  const engine: AnswerEnginePort = {
    stream(request) {
      requests.push(request);
      return (async function* () {
        for (const event of events) {
          yield event;
        }
      })();
    },
  };
  return { engine, requests };
};

export const YES_ANSWER: AnswerEngineEvent[] = [
  { kind: 'verdict', verdict: { answered: true, handoff: false, knowledgeDocumentIds: ['K03'] } },
  { kind: 'answer-delta', text: '山田花子です。' },
  { kind: 'completed', usage: { inputTokens: 500, outputTokens: 20 } },
];

export const createVisitorFixture = async (
  events: AnswerEngineEvent[] = YES_ANSWER,
  visitorRequestsPerMinute = 10,
  inquiryHandoffNotifier?: InquiryHandoffNotifier,
) => {
  const { db } = await createFixtureDatabase();
  const now = '2026-12-28T00:00:00.000Z';
  db.exec(`
    INSERT INTO web_widgets (id, tenant_id, site_code, allowed_origins_json, accepting_state) VALUES
      ('widget-sample-kobo', '${TENANT_SAMPLE_KOBO}', '${WIDGET_SITE_CODE}', '["${ALLOWED_PARENT}"]', 'accepting'),
      ('widget-other', '${TENANT_OTHER}', '${OTHER_SITE_CODE}', '["${OTHER_PARENT}"]', 'accepting');
    INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting) VALUES
      ('${TENANT_SAMPLE_KOBO}', 'Stellar Dune Reply', '株式会社星砂ラボ', NULL, 'ご質問をどうぞ。'),
      ('${TENANT_OTHER}', 'Other Bot', '別テナント', NULL, 'Hello');
    INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES
      ('K03', '${TENANT_SAMPLE_KOBO}', NULL, '代表者', '代表取締役は山田 花子。', NULL, 'published', '${now}'),
      ('K99', '${TENANT_SAMPLE_KOBO}', NULL, '下書き', '公開前の情報', NULL, 'draft', '${now}'),
      ('O01', '${TENANT_OTHER}', NULL, '別テナントの情報', '別の情報', NULL, 'published', '${now}');
  `);
  const { engine, requests } = recordingEngine(events);
  const app = createApp({
    sql: nodeSqliteClient(db),
    runtime: webCryptoRuntime(),
    passwordHasher: webCryptoPasswordHasher(1),
    secureCookies: false,
    publicBaseUrl: 'https://reply.example.test',
    answerEngine: engine,
    visitorRequestsPerMinute: visitorRequestsPerMinute,
    ...(inquiryHandoffNotifier === undefined ? {} : { inquiryHandoffNotifier }),
    recordings: createInMemoryRecordingFileStore(),
    inquiryServiceState: 'released',
  });
  return { app, db: db as DatabaseSync, requests };
};

export const parseEvents = (body: string): Array<{ event: string; data: unknown }> =>
  body
    .split('\n\n')
    .map((block) => block.trim())
    .filter((block) => block !== '')
    .map((block) => {
      const event = /^event: (.+)$/m.exec(block)?.[1] ?? 'message';
      const data = /^data: (.*)$/m.exec(block)?.[1] ?? 'null';
      return { event, data: JSON.parse(data) as unknown };
    });

export type VisitorApp = Awaited<ReturnType<typeof createVisitorFixture>>['app'];
