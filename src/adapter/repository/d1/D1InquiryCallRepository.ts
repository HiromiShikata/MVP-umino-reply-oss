import type { SqlClient } from '../SqlClient';

export interface CallRow {
  readonly callId: string;
  readonly inquiryId: string;
  readonly tenantId: string;
  readonly organizationId: string | null;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly durationSeconds: number | null;
  readonly recordingConsent: boolean;
  readonly transcriptConsent: boolean;
  readonly recordingStorageKey: string | null;
  readonly handoffReason: string | null;
  readonly handoffContactPhone: string | null;
  readonly title: string | null;
  readonly reception: CallReceptionRow | null;
}

export interface CallReceptionRow {
  readonly purpose: string | null;
  readonly companyName: string | null;
  readonly personName: string | null;
  readonly callbackPhoneNumber: string | null;
}

export interface TranscriptSegmentRow {
  readonly startOffsetMs: number;
  readonly speaker: 'visitor' | 'ai';
  readonly text: string;
}

interface CallDbRow {
  call_id: string;
  inquiry_id: string;
  tenant_id: string;
  organization_id: string | null;
  started_at: string;
  ended_at: string | null;
  recording_consent: number;
  transcript_consent: number;
  recording_storage_key: string | null;
  handoff_reason: string | null;
  handoff_contact_phone: string | null;
  title: string | null;
  reception_call_id: string | null;
  reception_purpose: string | null;
  reception_company_name: string | null;
  reception_person_name: string | null;
  reception_callback_phone_number: string | null;
}

const CALL_SELECT = `
  SELECT c.id AS call_id, c.id AS inquiry_id, i.tenant_id AS tenant_id, i.organization_id AS organization_id,
         c.started_at AS started_at, c.ended_at AS ended_at,
         c.recording_consent AS recording_consent, c.transcript_consent AS transcript_consent,
         c.recording_storage_key AS recording_storage_key,
         h.reason AS handoff_reason, h.contact_phone AS handoff_contact_phone,
         (SELECT s.text FROM inquiry_call_transcript_segments s
            WHERE s.inquiry_call_id = c.id AND s.speaker = 'visitor'
            ORDER BY s.start_offset_ms LIMIT 1) AS title,
         r.inquiry_call_id AS reception_call_id, r.purpose AS reception_purpose,
         r.company_name AS reception_company_name, r.person_name AS reception_person_name,
         r.callback_phone_number AS reception_callback_phone_number
  FROM inquiry_calls c
  JOIN inquiries i ON i.id = c.inquiry_id
  LEFT JOIN inquiry_handoffs h ON h.inquiry_id = c.inquiry_id
  LEFT JOIN inquiry_call_receptions r ON r.inquiry_call_id = c.id`;

const toCallRow = (row: CallDbRow): CallRow => ({
  callId: row.call_id,
  inquiryId: row.inquiry_id,
  tenantId: row.tenant_id,
  organizationId: row.organization_id,
  startedAt: row.started_at,
  endedAt: row.ended_at,
  durationSeconds:
    row.ended_at === null ? null : Math.round((Date.parse(row.ended_at) - Date.parse(row.started_at)) / 1000),
  recordingConsent: row.recording_consent === 1,
  transcriptConsent: row.transcript_consent === 1,
  recordingStorageKey: row.recording_storage_key,
  handoffReason: row.handoff_reason,
  handoffContactPhone: row.handoff_contact_phone,
  title: row.title,
  reception:
    row.reception_call_id === null
      ? null
      : {
          purpose: row.reception_purpose,
          companyName: row.reception_company_name,
          personName: row.reception_person_name,
          callbackPhoneNumber: row.reception_callback_phone_number,
        },
});

export const d1InquiryCallRepository = (sql: SqlClient) => ({
  async findCallerPhoneNumber(inquiryId: string): Promise<string | null> {
    const row = await sql.first<{ caller_phone_number: string | null }>(
      'SELECT caller_phone_number FROM inquiry_calls WHERE id = ?',
      [inquiryId],
    );
    return row?.caller_phone_number ?? null;
  },

  async createInboundCall(input: {
    readonly inquiryId: string;
    readonly tenantId: string;
    readonly organizationId: string | null;
    readonly phoneLineId: string;
    readonly startedAt: string;
    readonly callerPhoneNumber?: string | null;
  }): Promise<void> {
    await sql.run(
      `INSERT INTO inquiries (id, tenant_id, organization_id, channel, web_widget_id, phone_line_id, status, created_at)
       VALUES (?, ?, ?, 'phone', NULL, ?, 'open', ?)`,
      [input.inquiryId, input.tenantId, input.organizationId, input.phoneLineId, input.startedAt],
    );
    await sql.run(
      `INSERT INTO inquiry_calls (id, inquiry_id, started_at, recording_consent, transcript_consent, caller_phone_number)
       VALUES (?, ?, ?, 0, 0, ?)`,
      [input.inquiryId, input.inquiryId, input.startedAt, input.callerPhoneNumber ?? null],
    );
  },

  async recordConsent(input: {
    readonly callId: string;
    readonly consentType: 'recording' | 'transcript';
    readonly granted: boolean;
    readonly occurredAt: string;
    readonly id: string;
  }): Promise<void> {
    const column = input.consentType === 'recording' ? 'recording_consent' : 'transcript_consent';
    await sql.run(
      'INSERT INTO inquiry_call_consents (id, inquiry_call_id, consent_type, granted, occurred_at) VALUES (?, ?, ?, ?, ?)',
      [input.id, input.callId, input.consentType, input.granted ? 1 : 0, input.occurredAt],
    );
    await sql.run(`UPDATE inquiry_calls SET ${column} = ? WHERE id = ?`, [input.granted ? 1 : 0, input.callId]);
  },

  async appendTranscriptSegment(input: {
    readonly id: string;
    readonly callId: string;
    readonly startOffsetMs: number;
    readonly speaker: 'visitor' | 'ai';
    readonly text: string;
    readonly occurredAt: string;
  }): Promise<void> {
    await sql.run(
      `INSERT INTO inquiry_call_transcript_segments (id, inquiry_call_id, start_offset_ms, text, speaker, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [input.id, input.callId, input.startOffsetMs, input.text, input.speaker, input.occurredAt],
    );
  },

  async finishCall(input: {
    readonly inquiryId: string;
    readonly endedAt: string;
    readonly recordingStorageKey: string | null;
  }): Promise<void> {
    await sql.run('UPDATE inquiry_calls SET ended_at = ?, recording_storage_key = ? WHERE id = ?', [
      input.endedAt,
      input.recordingStorageKey,
      input.inquiryId,
    ]);
    await sql.run(
      "UPDATE inquiries SET status = 'answered' WHERE id = ? AND status = 'open' AND assignee_user_id IS NULL AND NOT EXISTS (SELECT 1 FROM inquiry_handoffs WHERE inquiry_id = ?)",
      [input.inquiryId, input.inquiryId],
    );
  },

  async recordHandoff(input: {
    readonly id: string;
    readonly callId: string;
    readonly reason: string;
  }): Promise<boolean> {
    const existing = await sql.first<{ id: string }>('SELECT id FROM inquiry_handoffs WHERE inquiry_id = ?', [
      input.callId,
    ]);
    if (existing !== null) return false;
    await sql.run("INSERT INTO inquiry_handoffs (id, inquiry_id, reason, status) VALUES (?, ?, ?, 'waiting')", [
      input.id,
      input.callId,
      input.reason,
    ]);
    await sql.run("UPDATE inquiries SET status = 'handoff' WHERE id = ?", [input.callId]);
    return true;
  },

  async setHandoffContactPhone(input: { readonly callId: string; readonly phone: string }): Promise<void> {
    await sql.run('UPDATE inquiry_handoffs SET contact_phone = ? WHERE inquiry_id = ?', [input.phone, input.callId]);
  },

  async withdrawCallContent(input: {
    readonly callId: string;
    readonly withdrawnAt: string;
    readonly ids: readonly [string, string];
  }): Promise<void> {
    await sql.run('DELETE FROM inquiry_call_transcript_segments WHERE inquiry_call_id = ?', [input.callId]);
    await sql.run(
      'UPDATE inquiry_calls SET recording_storage_key = NULL, recording_consent = 0, transcript_consent = 0, consent_withdrawn_at = ? WHERE id = ?',
      [input.withdrawnAt, input.callId],
    );
    const [recordingId, transcriptId] = input.ids;
    await sql.run(
      "INSERT INTO inquiry_call_consents (id, inquiry_call_id, consent_type, granted, occurred_at) VALUES (?, ?, 'recording', 0, ?), (?, ?, 'transcript', 0, ?)",
      [recordingId, input.callId, input.withdrawnAt, transcriptId, input.callId, input.withdrawnAt],
    );
  },

  async listCalls(tenantId: string): Promise<CallRow[]> {
    const rows = await sql.all<CallDbRow>(`${CALL_SELECT} WHERE i.tenant_id = ? ORDER BY c.started_at DESC, c.id`, [
      tenantId,
    ]);
    return rows.map(toCallRow);
  },

  async readCall(tenantId: string, inquiryId: string): Promise<CallRow | null> {
    const row = await sql.first<CallDbRow>(`${CALL_SELECT} WHERE i.tenant_id = ? AND c.id = ?`, [tenantId, inquiryId]);
    return row === null ? null : toCallRow(row);
  },

  async listTranscript(callId: string): Promise<TranscriptSegmentRow[]> {
    const rows = await sql.all<{ start_offset_ms: number; speaker: 'visitor' | 'ai'; text: string }>(
      `SELECT start_offset_ms, speaker, text FROM inquiry_call_transcript_segments
       WHERE inquiry_call_id = ? ORDER BY start_offset_ms, id`,
      [callId],
    );
    return rows.map((row) => ({ startOffsetMs: row.start_offset_ms, speaker: row.speaker, text: row.text }));
  },
});

export type D1InquiryCallRepository = ReturnType<typeof d1InquiryCallRepository>;
