import type { MailPort } from '../adapter-interface/MailPort';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { InvitationRepository } from '../adapter-interface/repository/InvitationRepository';
import type { UnsentInvitationRepository } from '../adapter-interface/repository/UnsentInvitationRepository';
import type { UserRepository } from '../adapter-interface/repository/UserRepository';
import { invitationHash, invitationPrepare, invitationSend } from './InvitationDeliver';

export const invitationDispatch =
  (deps: {
    userRepository: UserRepository;
    unsentRepository: UnsentInvitationRepository;
    invitationRepository: InvitationRepository;
    mail: MailPort;
    runtime: RuntimePort;
    publicBaseUrl: string;
    productName?: string;
  }) =>
  async (): Promise<void> => {
    const send = invitationSend({ mail: deps.mail, publicBaseUrl: deps.publicBaseUrl, productName: deps.productName });
    let firstError: unknown;
    const recordFailure = (error: unknown): void => {
      firstError ??= error;
    };
    for (const row of await deps.unsentRepository.list()) {
      try {
        if (row.sentAt !== null) {
          await deps.unsentRepository.delete(row.id);
          continue;
        }
        const user = await deps.userRepository.findByEmail(row.email);
        const pendingInvitation = await deps.invitationRepository.findPendingByEmail(row.email);
        if (
          user ||
          (pendingInvitation &&
            pendingInvitation.unsentInvitationId !== row.id &&
            Date.parse(pendingInvitation.expiresAt) > Date.parse(deps.runtime.nowIso()))
        ) {
          await deps.unsentRepository.delete(row.id);
          continue;
        }
        const prepared = invitationPrepare(deps.runtime)({
          tenantId: row.tenantId,
          email: row.email,
          roleId: row.roleId,
          createdAt: deps.runtime.nowIso(),
        });
        const invitation = { ...(await invitationHash(deps.runtime)(prepared)), unsentInvitationId: row.id };
        await deps.invitationRepository.insert(invitation);
        const result = await send({ email: row.email, token: prepared.token });
        if (!result.ok) {
          recordFailure(new Error('invitation mail failed'));
          try {
            await deps.invitationRepository.delete(invitation.id);
          } catch (error) {
            recordFailure(error);
          }
          continue;
        }
        try {
          await deps.unsentRepository.markSent(row.id, deps.runtime.nowIso());
        } catch (error) {
          recordFailure(error);
        }
        await deps.unsentRepository.delete(row.id);
      } catch (error) {
        recordFailure(error);
      }
    }
    if (firstError) throw firstError;
  };
