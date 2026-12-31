import { isPermission, type Permission } from '../../../domain/entity/permission/Permission';
import type { RoleKind } from '../../../domain/entity/role/Role';
import type { InquiryHandlingUser } from '../../../domain/policy/InquiryVisibility';
import type { InquiryRepository } from '../../../domain/usecase/adapter-interface/repository/InquiryRepository';
import type { SqlClient } from '../SqlClient';
import { deleteDependentsStatements } from './InquiryDependents';

export const listD1InquiryHandlingUsers = async (
  sql: SqlClient,
  tenantId: string,
  orderBy: 'displayName' | 'email' = 'displayName',
): Promise<InquiryHandlingUser[]> => {
  const users = await sql.all<{
    id: string;
    email: string;
    display_name: string;
    role_kind: RoleKind;
    role_id: string;
  }>(
    `SELECT u.id, u.email, u.display_name, r.kind AS role_kind, u.role_id FROM users u JOIN roles r ON r.id = u.role_id WHERE u.tenant_id = ? AND u.status = 'active' ORDER BY ${orderBy === 'email' ? 'u.email, u.id' : 'u.display_name, u.id'}`,
    [tenantId],
  );
  const permissions = await sql.all<{ role_id: string; permission: string }>(
    'SELECT rp.role_id, rp.permission FROM role_permissions rp JOIN roles r ON r.id = rp.role_id WHERE r.tenant_id = ?',
    [tenantId],
  );
  const roots = await sql.all<{ user_id: string; organization_id: string }>(
    'SELECT uvo.user_id, uvo.organization_id FROM user_viewable_organizations uvo JOIN users u ON u.id = uvo.user_id WHERE u.tenant_id = ?',
    [tenantId],
  );
  const permissionsByRole = new Map<string, Permission[]>();
  for (const row of permissions) {
    if (!isPermission(row.permission)) continue;
    const values = permissionsByRole.get(row.role_id) ?? [];
    values.push(row.permission);
    permissionsByRole.set(row.role_id, values);
  }
  const rootsByUser = new Map<string, string[]>();
  for (const row of roots) {
    const values = rootsByUser.get(row.user_id) ?? [];
    values.push(row.organization_id);
    rootsByUser.set(row.user_id, values);
  }
  return users.map((user) => ({
    userId: user.id,
    email: user.email,
    displayName: user.display_name,
    roleKind: user.role_kind,
    permissions: permissionsByRole.get(user.role_id) ?? [],
    viewableOrganizationIds: rootsByUser.get(user.id) ?? [],
  }));
};

const select = `SELECT i.id, i.channel, i.created_at, i.organization_id, o.name AS organization_name, i.assignee_user_id, u.display_name AS assignee_name, i.status AS inquiry_status, h.status AS handoff_status, h.reason AS handoff_reason,
  CASE WHEN i.channel = 'phone' THEN COALESCE((SELECT s.text FROM inquiry_call_transcript_segments s JOIN inquiry_calls c ON c.id = s.inquiry_call_id WHERE c.inquiry_id = i.id AND c.transcript_consent = 1 AND s.speaker = 'visitor' ORDER BY s.start_offset_ms, s.id LIMIT 1), '')
       ELSE COALESCE((SELECT body FROM inquiry_messages m WHERE m.inquiry_id = i.id ORDER BY m.created_at, m.id LIMIT 1), '') END AS question
  FROM inquiries i LEFT JOIN organizations o ON o.id = i.organization_id LEFT JOIN users u ON u.id = i.assignee_user_id LEFT JOIN inquiry_handoffs h ON h.inquiry_id = i.id`;
const clause = (ids: readonly string[] | null) =>
  ids === null
    ? { sql: '', params: [] as string[] }
    : ids.length
      ? { sql: ` AND i.organization_id IN (${ids.map(() => '?').join(',')})`, params: [...ids] }
      : { sql: ' AND 1=0', params: [] as string[] };
const record = (row: Record<string, string | number | null>) => ({
  id: String(row.id),
  channel: row.channel as 'web' | 'phone',
  createdAt: String(row.created_at),
  organizationId: row.organization_id as string | null,
  organizationName: row.organization_name as string | null,
  assigneeUserId: row.assignee_user_id as string | null,
  assigneeName: row.assignee_name as string | null,
  inquiryStatus: row.inquiry_status as 'open' | 'answered' | 'handoff' | 'closed',
  handoffStatus: row.handoff_status as string | null,
  handoffReason: row.handoff_reason as string | null,
  question: String(row.question ?? ''),
});

export const d1InquiryRepository = (sql: SqlClient): InquiryRepository => ({
  listHandlingUsers(tenantId, orderBy) {
    return listD1InquiryHandlingUsers(sql, tenantId, orderBy);
  },
  async list(input) {
    const visibility = clause(input.organizationIds);
    const params: (string | number | null)[] = [input.tenantId, ...visibility.params];
    let where = `i.tenant_id = ?${visibility.sql}`;
    if (input.channel !== null) {
      where += ' AND i.channel = ?';
      params.push(input.channel);
    }
    if (input.assignee !== null) {
      if (input.assignee === 'none') where += ' AND i.assignee_user_id IS NULL';
      else {
        where += ' AND i.assignee_user_id = ?';
        params.push(input.assignee);
      }
    }
    if (input.query !== null) {
      where +=
        ' AND (EXISTS (SELECT 1 FROM inquiry_messages qm WHERE qm.inquiry_id = i.id AND instr(lower(qm.body), lower(?)) > 0) OR instr(lower(h.reason), lower(?)) > 0)';
      params.push(input.query, input.query);
    }
    return (
      await sql.all<Record<string, string | number | null>>(
        `${select} WHERE ${where} ORDER BY i.created_at DESC, i.id DESC`,
        params,
      )
    ).map(record);
  },
  async find(input) {
    const visibility = clause(input.organizationIds);
    const row = await sql.first<Record<string, string | number | null>>(
      `${select} WHERE i.tenant_id = ? AND i.id = ?${visibility.sql}`,
      [input.tenantId, input.inquiryId, ...visibility.params],
    );
    return row ? record(row) : null;
  },
  async listMessages(inquiryId) {
    const rows = await sql.all<Record<string, string | number | null>>(
      'SELECT m.id,m.sender,m.body,m.created_at,d.id AS doc_id,d.title AS doc_title,d.status AS doc_status FROM inquiry_messages m LEFT JOIN inquiry_message_knowledge_documents md ON md.inquiry_message_id=m.id LEFT JOIN knowledge_documents d ON d.id=md.knowledge_document_id WHERE m.inquiry_id=? ORDER BY m.created_at,m.id',
      [inquiryId],
    );
    return rows.map((row) => ({
      id: String(row.id),
      sender: row.sender as 'visitor' | 'ai' | 'staff',
      body: String(row.body),
      createdAt: String(row.created_at),
      documentId: row.doc_id as string | null,
      documentTitle: row.doc_title as string | null,
      documentStatus: row.doc_status as 'draft' | 'published' | null,
    }));
  },
  async findHandoff(inquiryId) {
    const row = await sql.first<Record<string, string | null>>(
      'SELECT reason,contact_email,contact_phone,status FROM inquiry_handoffs WHERE inquiry_id=?',
      [inquiryId],
    );
    return row
      ? {
          reason: String(row.reason),
          contactEmail: row.contact_email ?? null,
          contactPhone: row.contact_phone ?? null,
          status: row.status as 'waiting' | 'accepted' | 'done',
        }
      : null;
  },
  async findCall(inquiryId) {
    const row = await sql.first<Record<string, string | number | null>>(
      'SELECT started_at,ended_at,recording_consent,transcript_consent,recording_storage_key FROM inquiry_calls WHERE inquiry_id=?',
      [inquiryId],
    );
    return row
      ? {
          startedAt: String(row.started_at),
          endedAt: row.ended_at as string | null,
          recordingConsent: Boolean(row.recording_consent),
          transcriptConsent: Boolean(row.transcript_consent),
          recordingStorageKey: row.recording_storage_key as string | null,
        }
      : null;
  },
  async listRecordingStorageKeys(inquiryId) {
    const rows = await sql.all<{ recording_storage_key: string | null }>(
      'SELECT recording_storage_key FROM inquiry_calls WHERE inquiry_id=? AND recording_storage_key IS NOT NULL',
      [inquiryId],
    );
    return rows.flatMap((row) => (row.recording_storage_key === null ? [] : [row.recording_storage_key]));
  },
  async insertMessage(input) {
    await sql.run("INSERT INTO inquiry_messages (id,inquiry_id,sender,body,created_at) VALUES (?,?, 'staff',?,?)", [
      input.id,
      input.inquiryId,
      input.body,
      input.createdAt,
    ]);
  },
  async updateHandoff(inquiryId, status) {
    await sql.run('UPDATE inquiry_handoffs SET status=? WHERE inquiry_id=?', [status, inquiryId]);
  },
  async hasHandoff(inquiryId) {
    return (await sql.first('SELECT id FROM inquiry_handoffs WHERE inquiry_id=?', [inquiryId])) !== null;
  },
  async updateAssignee(inquiryId, assigneeUserId) {
    await sql.run('UPDATE inquiries SET assignee_user_id=? WHERE id=?', [assigneeUserId, inquiryId]);
  },
  async reportError(input) {
    await sql.run(
      "UPDATE knowledge_documents SET status='draft' WHERE id IN (SELECT knowledge_document_id FROM inquiry_message_knowledge_documents WHERE inquiry_message_id=?)",
      [input.messageId],
    );
    await sql.run('INSERT INTO inquiry_error_reports VALUES (?,?,?,?,?,?)', [
      input.id,
      input.messageId,
      input.inquiryId,
      input.reason,
      input.userId,
      input.occurredAt,
    ]);
  },
  async delete(inquiryId) {
    for (const statement of deleteDependentsStatements('(?)')) await sql.run(statement, [inquiryId]);
    await sql.run('UPDATE ai_usage_records SET inquiry_id=NULL WHERE inquiry_id=?', [inquiryId]);
    await sql.run('UPDATE ai_usage_records SET inquiry_id=NULL WHERE inquiry_id=?', [inquiryId]);
    await sql.run(
      'DELETE FROM inquiry_message_knowledge_documents WHERE inquiry_message_id IN (SELECT id FROM inquiry_messages WHERE inquiry_id=?)',
      [inquiryId],
    );
    await sql.run(
      'DELETE FROM inquiry_call_transcript_segments WHERE inquiry_call_id IN (SELECT id FROM inquiry_calls WHERE inquiry_id=?)',
      [inquiryId],
    );
    await sql.run(
      'DELETE FROM inquiry_call_consents WHERE inquiry_call_id IN (SELECT id FROM inquiry_calls WHERE inquiry_id=?)',
      [inquiryId],
    );
    await sql.run('DELETE FROM inquiry_calls WHERE inquiry_id=?', [inquiryId]);
    await sql.run('DELETE FROM inquiry_messages WHERE inquiry_id=?', [inquiryId]);
    await sql.run('DELETE FROM inquiry_handoffs WHERE inquiry_id=?', [inquiryId]);
    await sql.run('DELETE FROM inquiries WHERE id=?', [inquiryId]);
  },
});
