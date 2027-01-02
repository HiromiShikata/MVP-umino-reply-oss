import type { AuditLog, AuditResult } from '../../../domain/entity/audit-log/AuditLog';
import type {
  AuditLogRepository,
  AuditLogWithActor,
} from '../../../domain/usecase/adapter-interface/repository/AuditLogRepository';
import type { SqlClient } from '../SqlClient';

interface AuditLogRow {
  id: string;
  tenant_id: string | null;
  actor_user_id: string | null;
  actor_name: string | null;
  action: string;
  target_name: string | null;
  target_type: string;
  target_id: string | null;
  result: AuditResult;
  occurred_at: string;
}

export const d1AuditLogRepository = (sql: SqlClient): AuditLogRepository => ({
  async append(log: AuditLog) {
    await sql.run(
      `INSERT INTO audit_logs (id, tenant_id, actor_user_id, action, target_type, target_id, result, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [log.id, log.tenantId, log.actorUserId, log.action, log.targetType, log.targetId, log.result, log.occurredAt],
    );
  },
  async listByTenant(tenantId, filter, limit, offset): Promise<AuditLogWithActor[]> {
    const rows = await sql.all<AuditLogRow>(
      `SELECT a.id, a.tenant_id, a.actor_user_id, u.display_name AS actor_name, a.action, a.target_type,
              a.target_id, a.result, a.occurred_at,
              CASE WHEN a.target_id IS NULL THEN NULL ELSE COALESCE(n.target_name,
                CASE
                  WHEN a.target_type = 'inquiry' THEN CASE WHEN inquiry_target.id IS NULL THEN '削除済みのお問い合わせ' ELSE
                    CASE inquiry_target.channel WHEN 'web' THEN 'Web' ELSE '電話' END || 'のお問い合わせ ' || strftime('%Y/%m/%d %H:%M', datetime(inquiry_target.created_at, '+9 hours')) END
                  WHEN a.target_type = 'inquiry_call' THEN CASE WHEN call_inquiry.id IS NULL THEN '削除済みのお問い合わせ' ELSE
                    CASE call_inquiry.channel WHEN 'web' THEN 'Web' ELSE '電話' END || 'のお問い合わせ ' || strftime('%Y/%m/%d %H:%M', datetime(call_inquiry.created_at, '+9 hours')) END
                  WHEN a.target_type = 'inquiry_message' THEN CASE WHEN message_inquiry.id IS NULL THEN '削除済みのお問い合わせ' ELSE
                    CASE message_inquiry.channel WHEN 'web' THEN 'Web' ELSE '電話' END || 'のお問い合わせ ' || strftime('%Y/%m/%d %H:%M', datetime(message_inquiry.created_at, '+9 hours')) END
                  WHEN a.target_type = 'organization' THEN (SELECT name FROM organizations WHERE id = a.target_id)
                  WHEN a.target_type = 'role' THEN (SELECT name FROM roles WHERE id = a.target_id)
                  WHEN a.target_type = 'tenant' THEN (SELECT name FROM tenants WHERE id = a.target_id)
                  WHEN a.target_type = 'user' THEN (SELECT display_name FROM users WHERE id = a.target_id)
                  WHEN a.target_type = 'knowledge_document' THEN (SELECT title FROM knowledge_documents WHERE id = a.target_id)
                  WHEN a.target_type = 'caller_company' THEN (SELECT name FROM caller_companies WHERE id = a.target_id)
                  WHEN a.target_type = 'industry' THEN (SELECT name FROM industries WHERE id = a.target_id)
                  WHEN a.target_type = 'bot_profile' THEN (SELECT bot_name FROM bot_profiles WHERE tenant_id = a.target_id)
                  WHEN a.target_type = 'phone_line' THEN (SELECT phone_number FROM phone_lines WHERE id = a.target_id)
                  WHEN a.target_type = 'web_widget' THEN (SELECT site_code FROM web_widgets WHERE id = a.target_id)
                  WHEN a.target_type IN ('directory_import', 'directoryImport') THEN (SELECT CASE kind WHEN 'users' THEN '利用者の一括登録' ELSE '組織の一括登録' END FROM directory_imports WHERE id = a.target_id)
                  WHEN a.target_type = 'invitation' THEN (SELECT email FROM invitations WHERE id = a.target_id)
                END) END AS target_name
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
       LEFT JOIN audit_log_target_names n ON n.target_type = a.target_type AND n.target_id = a.target_id
       LEFT JOIN inquiries inquiry_target ON a.target_type = 'inquiry' AND inquiry_target.id = a.target_id
       LEFT JOIN inquiry_calls call_target ON a.target_type = 'inquiry_call' AND call_target.id = a.target_id
       LEFT JOIN inquiries call_inquiry ON call_inquiry.id = call_target.inquiry_id
       LEFT JOIN inquiry_messages message_target ON a.target_type = 'inquiry_message' AND message_target.id = a.target_id
       LEFT JOIN inquiries message_inquiry ON message_inquiry.id = message_target.inquiry_id
       WHERE a.tenant_id = ?
       AND (? IS NULL OR a.occurred_at >= ?) AND (? IS NULL OR a.occurred_at < ?)
       AND (? IS NULL OR a.actor_user_id = ?) AND (? IS NULL OR a.action = ?)
       ORDER BY a.occurred_at DESC, a.id DESC LIMIT ? OFFSET ?`,
      [
        tenantId,
        filter.occurredFrom,
        filter.occurredFrom,
        filter.occurredBefore,
        filter.occurredBefore,
        filter.actorUserId,
        filter.actorUserId,
        filter.action,
        filter.action,
        limit,
        offset,
      ],
    );
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id,
      actorUserId: row.actor_user_id,
      actorName: row.actor_name,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      targetName: row.target_name,
      result: row.result,
      occurredAt: row.occurred_at,
    }));
  },
});
