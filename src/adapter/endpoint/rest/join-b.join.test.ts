import { describe, expect, it } from 'vitest';
import { d1BotProfileRepository } from '../../repository/d1/D1BotProfileRepository';
import { d1PhoneLineRepository } from '../../repository/d1/D1PhoneLineRepository';
import { d1PublishedKnowledgeRepository } from '../../repository/d1/D1PublishedKnowledgeRepository';
import { nodeSqliteClient } from '../../repository/sqlite/NodeSqliteClient';
import { InquiryCallSession, type InquiryCallStore, type RealtimeConnection } from '../phone/InquiryCallSession';
import { createTwilioMediaStreamSimulator } from '../phone/TwilioMediaStreamSimulator.test-support';
import { createFixtureDatabase, TENANT_SAMPLE_KOBO } from './testing/AppFixture';
import { ALLOWED_PARENT, createVisitorFixture, parseEvents, WIDGET_SITE_CODE } from './testing/VisitorFixture';

class RealtimeFake implements RealtimeConnection {
  readonly sent: Array<Record<string, unknown>> = [];
  private readonly listeners: Array<(event: string) => void> = [];
  send(event: string): void {
    this.sent.push(JSON.parse(event) as Record<string, unknown>);
  }
  onEvent(listener: (event: string) => void): void {
    this.listeners.push(listener);
  }
  close(): void {}
  emit(event: Record<string, unknown>): void {
    for (const listener of this.listeners) listener(JSON.stringify(event));
  }
  instructions(): string[] {
    return this.sent
      .filter((event) => event.type === 'response.create')
      .map((event) => (event.response as { instructions?: string }).instructions ?? '');
  }
}

class StoreFake implements InquiryCallStore {
  readonly handoffs: string[] = [];
  turns = 0;
  async recordConsent(): Promise<void> {}
  async appendTranscriptSegment(): Promise<void> {}
  appendRecordingAudio(): void {}
  async recordHandoff(
    reason: 'outside_reception_hours' | 'ungrounded_answer' | 'monthly_ai_usage_limit',
  ): Promise<void> {
    this.handoffs.push(reason);
  }
  async recordContactPhone(): Promise<void> {}
  async withdrawCallContent(): Promise<void> {}
  async endCall(): Promise<void> {}
  recordReceivedAudio(): void {}
  async recordAiCost(): Promise<void> {}
  async isAiSpendLimitReached(): Promise<boolean> {
    return false;
  }
  async readAiTurnsThisMonth(): Promise<number> {
    return this.turns;
  }
  async incrementAiTurns(): Promise<void> {}
}

describe('join-b answer composition', () => {
  it('uses published knowledge with the widget, bot profile, and phone settings while excluding draft knowledge', async () => {
    const visitor = await createVisitorFixture();
    const widget = await visitor.app.request(`/api/v1/visitor/widgets/${WIDGET_SITE_CODE}`, {
      headers: { 'x-parent-origin': ALLOWED_PARENT },
    });
    expect(await widget.json()).toMatchObject({
      botName: 'Stellar Dune Reply',
      firstGreeting: 'ご質問をどうぞ。',
    });
    const answer = await visitor.app.request(`/api/v1/visitor/widgets/${WIDGET_SITE_CODE}/inquiries`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-parent-origin': ALLOWED_PARENT,
      },
      body: JSON.stringify({ question: '代表者は誰ですか。' }),
    });
    const finished = parseEvents(await answer.text()).at(-1)?.data as {
      message: { citedKnowledgeTitles: string[] };
    };
    expect(finished.message.citedKnowledgeTitles).toEqual(['代表者']);
    expect(visitor.requests[0]?.documents.map(({ id, title }) => ({ id, title }))).toEqual([
      { id: 'K03', title: '代表者' },
    ]);

    const { db } = await createFixtureDatabase();
    db.exec(`
      INSERT INTO bot_profiles (tenant_id, bot_name, company_name, icon_storage_key, first_greeting)
      VALUES ('${TENANT_SAMPLE_KOBO}', 'Support Bot', 'Example Company', NULL, 'Welcome');
      INSERT INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at)
      VALUES ('K03', '${TENANT_SAMPLE_KOBO}', NULL, 'Published', 'Published answer', NULL, 'published', '2026-12-28T00:00:00.000Z'),
        ('K99', '${TENANT_SAMPLE_KOBO}', NULL, 'Draft', 'Draft answer', NULL, 'draft', '2026-12-28T00:00:00.000Z');
      INSERT INTO phone_lines (id, tenant_id, phone_number, business_hours_json, out_of_hours_guidance, handoff_destination,
        greeting_text, recording_consent_text, transcript_consent_text)
      VALUES ('line-join-b', '${TENANT_SAMPLE_KOBO}', NULL, '{"start":"09:00","end":"22:00"}', '時間外です。', NULL,
        '保存済みの電話案内です。', '録音の確認です。', '文字起こしの確認です。');
    `);
    const sql = nodeSqliteClient(db);
    const documents = await d1PublishedKnowledgeRepository(sql).listPublished(TENANT_SAMPLE_KOBO);
    const line = await d1PhoneLineRepository(sql).findByTenant(TENANT_SAMPLE_KOBO);
    const profile = await d1BotProfileRepository(sql).findByTenantId(TENANT_SAMPLE_KOBO);
    expect(documents.map(({ id }) => id)).toEqual(['K03']);
    expect(line?.greetingText).toBe('保存済みの電話案内です。');
    expect(profile?.botName).toBe('Support Bot');

    const realtime = new RealtimeFake();
    const store = new StoreFake();
    const session = new InquiryCallSession({
      realtime,
      store,
      reportAnswerFailure: async () => undefined,
      clock: () => '2026-12-28T00:00:00.000Z',
      isReceptionOpen: () => true,
      outOfHoursGuidance: line?.outOfHoursGuidance ?? '',
      companyName: 'テスト株式会社',
      texts: {
        greeting: line?.greetingText ?? '',
        recordingQuestion: line?.recordingConsentText ?? '',
        transcriptQuestion: line?.transcriptConsentText ?? '',
      },
      publishedKnowledgeIds: documents.map(({ id }) => id),
    });
    const twilio = createTwilioMediaStreamSimulator();
    await session.handleSocketMessage(twilio.start());
    expect(realtime.instructions()[0]).toContain('保存済みの電話案内です。録音の確認です。');
    realtime.emit({ type: 'conversation.item.input_audio_transcription.completed', transcript: '質問です' });
    realtime.emit({
      type: 'response.function_call_arguments.done',
      name: 'answer_grounding',
      arguments: JSON.stringify({ isQuestion: true, knowledgeDocumentId: 'K99' }),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(store.handoffs).toEqual(['ungrounded_answer']);
  });
});
