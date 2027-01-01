import type { MailPort } from '../../domain/usecase/adapter-interface/MailPort';
import type { RuntimePort } from '../../domain/usecase/adapter-interface/RuntimePort';
import { invitationDispatch } from '../../domain/usecase/invitation/InvitationDispatch';
import { d1InvitationRepository } from '../repository/d1/D1InvitationRepository';
import { d1UnsentInvitationRepository } from '../repository/d1/D1UnsentInvitationRepository';
import { d1UserRepository } from '../repository/d1/D1UserRepository';
import type { SqlClient } from '../repository/SqlClient';
import type { EmailSendBinding } from './CloudflareEmailMailPort';
import { cloudflareEmailMailPort, deliverQueuedMail } from './CloudflareEmailMailPort';
import { d1OutboxMailPort } from './D1OutboxMailPort';

export const mailDelivery = (input: {
  readonly email?: EmailSendBinding;
  readonly from?: string;
  readonly publicBaseUrl: string;
  readonly sql: SqlClient;
  readonly runtime: RuntimePort;
  readonly operatorErrorTo?: string;
  readonly productName?: string;
}): { mail: MailPort; deliverQueued: () => Promise<void> } => {
  if (input.email) {
    if (!input.from) throw new Error('MAIL_FROM is required');
    const deliveryInput = {
      email: input.email,
      from: input.from,
      sql: input.sql,
      runtime: input.runtime,
      operatorErrorTo: input.operatorErrorTo,
      productName: input.productName,
    };
    return {
      mail: cloudflareEmailMailPort(deliveryInput),
      deliverQueued: async () => {
        const dispatch = invitationDispatch({
          userRepository: d1UserRepository(input.sql),
          unsentRepository: d1UnsentInvitationRepository(input.sql),
          invitationRepository: d1InvitationRepository(input.sql),
          mail: cloudflareEmailMailPort(deliveryInput),
          runtime: input.runtime,
          publicBaseUrl: input.publicBaseUrl,
          productName: input.productName,
        });
        let dispatchError: unknown;
        try {
          await dispatch();
        } catch (error) {
          dispatchError = error;
        }
        await deliverQueuedMail(deliveryInput);
        if (dispatchError) throw dispatchError;
      },
    };
  }
  const hostname = new URL(input.publicBaseUrl).hostname;
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return { mail: d1OutboxMailPort(input), deliverQueued: async () => undefined };
  }
  throw new Error('EMAIL binding is required');
};
