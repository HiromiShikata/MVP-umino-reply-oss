import {
  notificationDeliveryQuerySchema,
  notificationDestinationCreateSchema,
  notificationDestinationStateSchema,
} from '../../../contract/v1/schemas';
import { isAllowedWebhookUrl } from '../../../domain/policy/WebhookUrl';
import { auditLogAppend } from '../../../domain/usecase/audit-log/AuditLogAppend';
import { decryptWebhookUrl, encryptWebhookUrl } from '../../notification/notificationWebhookCrypto';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { apiError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { parseJson } from './handlerSupport';

type DestinationRow = {
  id: string;
  tenant_id: string;
  kind: 'email' | 'slack' | 'teams' | 'google_chat';
  name: string;
  email_address: string | null;
  webhook_url_tail: string | null;
  state: 'active' | 'stopped';
  created_at: string;
};
const dto = (row: DestinationRow) => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  emailAddress: row.email_address,
  webhookUrlTail: row.webhook_url_tail,
  state: row.state,
  createdAt: row.created_at,
});
const unavailable = (deps: HandlerDependencies, c: Parameters<HandlerMap[string]>[0]) =>
  deps.phoneReceptionState !== 'released' ? apiError(c, 'not_implemented') : null;

export const notificationDestinationHandlers = (deps: HandlerDependencies): HandlerMap => {
  const audit = d1AuditLogRepository(deps.sql);
  const appendAudit = async (
    c: Parameters<HandlerMap[string]>[0],
    tenantId: string,
    action: string,
    id: string,
    name: string,
  ) => {
    const session = c.get('session');
    await auditLogAppend({ auditLogRepository: audit, runtime: deps.runtime })({
      tenantId,
      actorUserId: session?.actor.userId ?? null,
      action,
      targetType: 'notification_destination',
      targetId: id,
      result: 'success',
    });
    await deps.sql.run(
      'INSERT OR REPLACE INTO audit_log_target_names (target_type, target_id, target_name) VALUES (?, ?, ?)',
      ['notification_destination', id, name],
    );
  };
  const find = async (tenantId: string, id: string) =>
    deps.sql.first<DestinationRow>(
      'SELECT id, tenant_id, kind, name, email_address, webhook_url_tail, state, created_at FROM notification_destinations WHERE tenant_id = ? AND id = ?',
      [tenantId, id],
    );
  return {
    'notificationDestination.list': async (c) => {
      const off = unavailable(deps, c);
      if (off) return off;
      const rows = await deps.sql.all<DestinationRow>(
        'SELECT id, tenant_id, kind, name, email_address, webhook_url_tail, state, created_at FROM notification_destinations WHERE tenant_id = ? ORDER BY created_at, id',
        [c.req.param('tenantId') ?? ''],
      );
      return c.json(
        { destinations: rows.map(dto), webhookRegistrationAvailable: (deps.notificationWebhookKey?.length ?? 0) >= 32 },
        200,
      );
    },
    'notificationDestination.create': async (c) => {
      const off = unavailable(deps, c);
      if (off) return off;
      const body = await parseJson(c, notificationDestinationCreateSchema);
      if (!body.ok) return body.response;
      const tenantId = c.req.param('tenantId') ?? '';
      const isEmail = body.value.kind === 'email';
      if (
        isEmail
          ? body.value.emailAddress === undefined || body.value.webhookUrl !== undefined
          : body.value.webhookUrl === undefined ||
            body.value.emailAddress !== undefined ||
            !isAllowedWebhookUrl(body.value.kind as 'slack' | 'teams' | 'google_chat', body.value.webhookUrl)
      )
        return apiError(c, 'invalid_input');
      if (!isEmail && (deps.notificationWebhookKey?.length ?? 0) < 32)
        return apiError(c, 'conflict', '暗号鍵が設定されていません。');
      const id = deps.runtime.newId();
      const createdAt = deps.runtime.nowIso();
      const encrypted = isEmail
        ? null
        : await encryptWebhookUrl(deps.notificationWebhookKey as string, body.value.webhookUrl as string);
      const tail = isEmail ? null : (body.value.webhookUrl as string).slice(-4);
      await deps.sql.run(
        "INSERT INTO notification_destinations (id, tenant_id, kind, name, email_address, webhook_url_encrypted, webhook_url_tail, state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)",
        [id, tenantId, body.value.kind, body.value.name, body.value.emailAddress ?? null, encrypted, tail, createdAt],
      );
      await appendAudit(c, tenantId, 'notificationDestination.create', id, body.value.name);
      const row = await find(tenantId, id);
      return c.json({ destination: dto(row as DestinationRow) }, 201);
    },
    'notificationDestination.state.update': async (c) => {
      const off = unavailable(deps, c);
      if (off) return off;
      const body = await parseJson(c, notificationDestinationStateSchema);
      if (!body.ok) return body.response;
      const tenantId = c.req.param('tenantId') ?? '';
      const row = await find(tenantId, c.req.param('destinationId') ?? '');
      if (row === null) return apiError(c, 'not_found');
      await deps.sql.run('UPDATE notification_destinations SET state = ? WHERE id = ? AND tenant_id = ?', [
        body.value.state,
        row.id,
        tenantId,
      ]);
      if (body.value.state === 'stopped')
        await deps.sql.run(
          "UPDATE notification_deliveries SET state = 'failed', failure = 'destination_stopped', updated_at = ? WHERE destination_id = ? AND tenant_id = ? AND state = 'pending'",
          [deps.runtime.nowIso(), row.id, tenantId],
        );
      await appendAudit(c, tenantId, 'notificationDestination.state.update', row.id, row.name);
      return c.json({ destination: dto({ ...row, state: body.value.state }) }, 200);
    },
    'notificationDestination.test': async (c) => {
      const off = unavailable(deps, c);
      if (off) return off;
      const tenantId = c.req.param('tenantId') ?? '';
      const row = await find(tenantId, c.req.param('destinationId') ?? '');
      if (row === null) return apiError(c, 'not_found');
      let failure: string | null = null;
      try {
        if (row.kind === 'email') {
          if (row.email_address === null || deps.mail === undefined) failure = 'mail_error';
          else
            await deps.mail.send({
              kind: 'callNotification',
              to: row.email_address,
              subject: '通知先の試し送り',
              body: '通知先の試し送りです。',
            });
        } else if ((deps.notificationWebhookKey?.length ?? 0) < 32) failure = 'webhook_unreadable';
        else {
          const encrypted = await deps.sql.first<{ webhook_url_encrypted: string | null }>(
            'SELECT webhook_url_encrypted FROM notification_destinations WHERE id = ?',
            [row.id],
          );
          const url =
            encrypted?.webhook_url_encrypted === null || encrypted === null
              ? null
              : await decryptWebhookUrl(deps.notificationWebhookKey as string, encrypted.webhook_url_encrypted);
          if (url === null) failure = 'webhook_unreadable';
          else {
            const response = await (deps.notificationFetch ?? fetch)(url, {
              method: 'POST',
              redirect: 'manual',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(
                row.kind === 'slack' ? { text: '通知先の試し送り', mrkdwn: false } : { text: '通知先の試し送り' },
              ),
              signal: AbortSignal.timeout(10_000),
            });
            if (!response.ok) failure = `http_${response.status}`;
          }
        }
      } catch {
        failure = row.kind === 'email' ? 'mail_error' : 'network_error';
      }
      await appendAudit(c, tenantId, 'notificationDestination.test', row.id, row.name);
      return c.json({ delivered: failure === null, failure }, 200);
    },
    'notificationDelivery.list': async (c) => {
      const off = unavailable(deps, c);
      if (off) return off;
      const tenantId = c.req.param('tenantId') ?? '';
      const query = notificationDeliveryQuerySchema.safeParse({
        limit: c.req.query('limit'),
        offset: c.req.query('offset'),
      });
      if (!query.success) return apiError(c, 'invalid_input');
      const rows = await deps.sql.all<{
        id: string;
        inquiry_call_id: string;
        destination_id: string;
        destination_name: string;
        destination_kind: 'email' | 'slack' | 'teams' | 'google_chat';
        state: 'pending' | 'delivered' | 'failed';
        attempt_count: number;
        failure: string | null;
        call_started_at: string;
        updated_at: string;
      }>(
        'SELECT d.id, d.inquiry_call_id, d.destination_id, n.name AS destination_name, n.kind AS destination_kind, d.state, d.attempt_count, d.failure, c.started_at AS call_started_at, d.updated_at FROM notification_deliveries d JOIN notification_destinations n ON n.id = d.destination_id JOIN inquiry_calls c ON c.id = d.inquiry_call_id WHERE d.tenant_id = ? ORDER BY d.updated_at DESC, d.id DESC LIMIT ? OFFSET ?',
        [tenantId, query.data.limit, query.data.offset],
      );
      const total = await deps.sql.first<{ count: number }>(
        'SELECT COUNT(*) AS count FROM notification_deliveries WHERE tenant_id = ?',
        [tenantId],
      );
      return c.json(
        {
          deliveries: rows.map((row) => ({
            id: row.id,
            callId: row.inquiry_call_id,
            destinationId: row.destination_id,
            destinationName: row.destination_name,
            destinationKind: row.destination_kind,
            state: row.state,
            attemptCount: row.attempt_count,
            failure: row.failure,
            callStartedAt: row.call_started_at,
            updatedAt: row.updated_at,
          })),
          total: total?.count ?? 0,
        },
        200,
      );
    },
  };
};
