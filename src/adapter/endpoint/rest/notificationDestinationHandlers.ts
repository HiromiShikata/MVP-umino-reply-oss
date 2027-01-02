import {
  notificationDeliveryQuerySchema,
  notificationDestinationCreateSchema,
  notificationDestinationStateSchema,
} from '../../../contract/v1/schemas';
import type { NotificationDestination } from '../../../domain/entity/notification-destination/NotificationDestination';
import { isAllowedWebhookUrl } from '../../../domain/policy/WebhookUrl';
import { auditLogAppend } from '../../../domain/usecase/audit-log/AuditLogAppend';
import { notificationDeliveryList } from '../../../domain/usecase/notification-delivery/NotificationDeliveryList';
import { notificationDestinationCreate } from '../../../domain/usecase/notification-destination/NotificationDestinationCreate';
import { notificationDestinationList } from '../../../domain/usecase/notification-destination/NotificationDestinationList';
import { notificationDestinationStateUpdate } from '../../../domain/usecase/notification-destination/NotificationDestinationStateUpdate';
import { notificationDestinationTest } from '../../../domain/usecase/notification-destination/NotificationDestinationTest';
import { notificationSender } from '../../notification/notificationSender';
import { decryptWebhookUrl, encryptWebhookUrl } from '../../notification/notificationWebhookCrypto';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1NotificationDeliveryRepository } from '../../repository/d1/D1NotificationDeliveryRepository';
import { d1NotificationDestinationRepository } from '../../repository/d1/D1NotificationDestinationRepository';
import { apiError } from './errorResponse';
import type { HandlerDependencies, HandlerMap } from './handlerSupport';
import { parseJson } from './handlerSupport';

const dto = (destination: NotificationDestination) => ({
  id: destination.id,
  kind: destination.kind,
  name: destination.name,
  emailAddress: destination.emailAddress,
  webhookUrlTail: destination.webhookUrlTail,
  state: destination.state,
  createdAt: destination.createdAt,
});
const unavailable = (deps: HandlerDependencies, c: Parameters<HandlerMap[string]>[0]) =>
  deps.phoneReceptionState !== 'released' ? apiError(c, 'not_implemented') : null;

export const notificationDestinationHandlers = (deps: HandlerDependencies): HandlerMap => {
  const destinationRepository = d1NotificationDestinationRepository(deps.sql);
  const deliveryRepository = d1NotificationDeliveryRepository(deps.sql);
  const audit = d1AuditLogRepository(deps.sql);
  const appendAudit = async (
    c: Parameters<HandlerMap[string]>[0],
    tenantId: string,
    action: string,
    destination: NotificationDestination,
  ) => {
    const session = c.get('session');
    await auditLogAppend({ auditLogRepository: audit, runtime: deps.runtime })({
      tenantId,
      actorUserId: session?.actor.userId ?? null,
      action,
      targetType: 'notification_destination',
      targetId: destination.id,
      result: 'success',
    });
  };
  return {
    'notificationDestination.list': async (c) => {
      const off = unavailable(deps, c);
      if (off) return off;
      const destinations = await notificationDestinationList(destinationRepository)(c.req.param('tenantId') ?? '');
      return c.json(
        {
          destinations: destinations.map(dto),
          webhookRegistrationAvailable: (deps.notificationWebhookKey?.length ?? 0) >= 32,
        },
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
      const encryptedWebhookUrl = isEmail
        ? null
        : await encryptWebhookUrl(deps.notificationWebhookKey as string, body.value.webhookUrl as string);
      const destination = await notificationDestinationCreate({
        repository: destinationRepository,
        runtime: deps.runtime,
      })({
        tenantId,
        kind: body.value.kind,
        name: body.value.name,
        emailAddress: body.value.emailAddress ?? null,
        encryptedWebhookUrl,
        webhookUrlTail: isEmail ? null : (body.value.webhookUrl as string).slice(-4),
      });
      await appendAudit(c, tenantId, 'notificationDestination.create', destination);
      return c.json({ destination: dto(destination) }, 201);
    },
    'notificationDestination.state.update': async (c) => {
      const off = unavailable(deps, c);
      if (off) return off;
      const body = await parseJson(c, notificationDestinationStateSchema);
      if (!body.ok) return body.response;
      const tenantId = c.req.param('tenantId') ?? '';
      const destination = await destinationRepository.find({
        tenantId,
        destinationId: c.req.param('destinationId') ?? '',
      });
      if (destination === null) return apiError(c, 'not_found');
      await notificationDestinationStateUpdate({ repository: destinationRepository, runtime: deps.runtime })({
        tenantId,
        destinationId: destination.id,
        state: body.value.state,
      });
      const updated = { ...destination, state: body.value.state };
      await appendAudit(c, tenantId, 'notificationDestination.state.update', updated);
      return c.json({ destination: dto(updated) }, 200);
    },
    'notificationDestination.test': async (c) => {
      const off = unavailable(deps, c);
      if (off) return off;
      const tenantId = c.req.param('tenantId') ?? '';
      const destination = await destinationRepository.find({
        tenantId,
        destinationId: c.req.param('destinationId') ?? '',
      });
      if (destination === null) return apiError(c, 'not_found');
      const result = await notificationDestinationTest({
        repository: destinationRepository,
        mail: deps.mail,
        sender: notificationSender(destination.kind === 'email' ? 'slack' : destination.kind),
        crypto: { decrypt: decryptWebhookUrl },
        fetch: deps.notificationFetch ?? fetch,
        webhookKey: deps.notificationWebhookKey,
      })({ tenantId, destinationId: destination.id });
      await appendAudit(c, tenantId, 'notificationDestination.test', destination);
      return c.json(result, 200);
    },
    'notificationDelivery.list': async (c) => {
      const off = unavailable(deps, c);
      if (off) return off;
      const query = notificationDeliveryQuerySchema.safeParse({
        limit: c.req.query('limit'),
        offset: c.req.query('offset'),
      });
      if (!query.success) return apiError(c, 'invalid_input');
      const result = await notificationDeliveryList(deliveryRepository)({
        tenantId: c.req.param('tenantId') ?? '',
        limit: query.data.limit,
        offset: query.data.offset,
      });
      return c.json(
        {
          deliveries: result.deliveries.map((delivery) => ({
            id: delivery.id,
            callId: delivery.inquiryCallId,
            destinationId: delivery.destinationId,
            destinationName: delivery.destinationName,
            destinationKind: delivery.destinationKind,
            state: delivery.state,
            attemptCount: delivery.attemptCount,
            failure: delivery.failure,
            callStartedAt: delivery.callStartedAt,
            updatedAt: delivery.updatedAt,
          })),
          total: result.total,
        },
        200,
      );
    },
  };
};
