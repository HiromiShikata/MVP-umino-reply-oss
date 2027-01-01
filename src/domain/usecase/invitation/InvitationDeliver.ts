import type { Invitation } from '../../entity/invitation/Invitation';
import { productNameOf } from '../../policy/ProductName';
import type { MailPort } from '../adapter-interface/MailPort';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import { failure, type Result, success } from '../Result';

const INVITATION_LIFETIME_MILLISECONDS = 72 * 60 * 60 * 1000;
type InvitationDraft = Omit<Invitation, 'tokenHash'>;

export const invitationMailBody = (url: string, productName: string): string =>
  `${productName} に招待されました。次のリンクから 72 時間以内に参加してください。\n${url}\n`;

export const invitationPrepare =
  (runtime: RuntimePort) =>
  (input: {
    tenantId: string;
    email: string;
    roleId: string;
    createdAt: string;
  }): { invitation: InvitationDraft; token: string } => {
    const token = runtime.newSecret();
    const invitation: InvitationDraft = {
      id: runtime.newId(),
      tenantId: input.tenantId,
      email: input.email,
      roleId: input.roleId,
      status: 'pending',
      expiresAt: new Date(Date.parse(input.createdAt) + INVITATION_LIFETIME_MILLISECONDS).toISOString(),
      createdAt: input.createdAt,
    };
    return { invitation, token };
  };

export const invitationHash =
  (runtime: RuntimePort) =>
  async (prepared: { invitation: InvitationDraft; token: string }): Promise<Invitation> => ({
    ...prepared.invitation,
    tokenHash: await runtime.hashSecret(prepared.token),
  });

export const invitationSend =
  (deps: { mail: MailPort | null; publicBaseUrl: string; productName?: string }) =>
  async (input: { email: string; token: string }): Promise<Result<void>> => {
    if (!deps.mail) return failure({ code: 'mail_failed' });
    try {
      await deps.mail.send({
        kind: 'invitation',
        to: input.email,
        subject: '招待のお知らせ',
        body: invitationMailBody(`${deps.publicBaseUrl}/invitations/${input.token}`, productNameOf(deps.productName)),
      });
    } catch (error) {
      console.error('invitation mail could not be sent', error);
      return failure({ code: 'mail_failed' });
    }
    return success(undefined);
  };

export const invitationDeliver =
  (deps: { mail: MailPort | null; runtime: RuntimePort; publicBaseUrl: string; productName?: string }) =>
  async (input: {
    tenantId: string;
    email: string;
    roleId: string;
    createdAt: string;
  }): Promise<Result<Invitation>> => {
    const prepared = invitationPrepare(deps.runtime)(input);
    const invitation = await invitationHash(deps.runtime)(prepared);
    const result = await invitationSend({
      mail: deps.mail,
      publicBaseUrl: deps.publicBaseUrl,
      productName: deps.productName,
    })({
      email: input.email,
      token: prepared.token,
    });
    return result.ok ? success(invitation) : result;
  };
