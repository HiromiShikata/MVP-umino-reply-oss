import { describe, expect, it } from 'vitest';
import type { Invitation } from '../../entity/invitation/Invitation';
import type { InvitationRepository } from '../adapter-interface/repository/InvitationRepository';
import type { UnsentInvitation } from '../adapter-interface/repository/UnsentInvitationRepository';
import type { UserRepository } from '../adapter-interface/repository/UserRepository';
import { invitationDispatch } from './InvitationDispatch';

const createFixture = (options?: {
  insertFailureIds?: string[];
  markSentFailureIds?: string[];
  invitationDeleteFailureIds?: string[];
  sendFailureEmails?: string[];
  unsentDeleteFailureIds?: string[];
  existingPendingInvitation?: Invitation;
  existingUserEmails?: string[];
  blockedSendEmail?: string;
}) => {
  const unsentRows: UnsentInvitation[] = [
    {
      id: 'unsent-1',
      tenantId: 'tenant-1',
      email: 'first@example.com',
      roleId: 'role-1',
      createdAt: '2026-12-31T00:00:00.000Z',
      sentAt: null,
    },
    {
      id: 'unsent-2',
      tenantId: 'tenant-1',
      email: 'second@example.com',
      roleId: 'role-1',
      createdAt: '2026-12-31T00:00:00.000Z',
      sentAt: null,
    },
  ];
  const invitations = new Map<string, Invitation>();
  if (options?.existingPendingInvitation) {
    invitations.set(options.existingPendingInvitation.id, options.existingPendingInvitation);
  }
  const inserted: Invitation[] = [];
  const deletedInvitations: string[] = [];
  const sentEmails: string[] = [];
  const insertFailureIds = new Set(options?.insertFailureIds ?? []);
  const markSentFailureIds = new Set(options?.markSentFailureIds ?? []);
  const invitationDeleteFailureIds = new Set(options?.invitationDeleteFailureIds ?? []);
  const sendFailureEmails = new Set(options?.sendFailureEmails ?? []);
  const unsentDeleteFailureIds = new Set(options?.unsentDeleteFailureIds ?? []);
  const existingUserEmails = new Set(options?.existingUserEmails ?? []);
  const generatedInvitationIds =
    options?.existingPendingInvitation || options?.existingUserEmails
      ? ['invitation-2']
      : ['invitation-1', 'invitation-2'];
  let generatedInvitationIdIndex = 0;
  let blockedSendUsed = false;
  let releaseBlockedSend: () => void = () => undefined;
  let sendStartedResolve: () => void = () => undefined;
  const sendStarted = new Promise<void>((resolve) => {
    sendStartedResolve = resolve;
  });
  const blockedSend = new Promise<void>((resolve) => {
    releaseBlockedSend = resolve;
  });

  const invitationRepository: InvitationRepository & { delete: (id: string) => Promise<void> } = {
    insert: async (invitation) => {
      if (insertFailureIds.has(invitation.id)) throw new Error(`insert failed: ${invitation.id}`);
      if (invitations.has(invitation.id)) throw new Error(`duplicate invitation id: ${invitation.id}`);
      inserted.push(invitation);
      invitations.set(invitation.id, invitation);
    },
    delete: async (invitationId) => {
      deletedInvitations.push(invitationId);
      if (invitationDeleteFailureIds.has(invitationId)) throw new Error(`invitation delete failed: ${invitationId}`);
      invitations.delete(invitationId);
    },
    findByTokenHash: async (tokenHash) =>
      [...invitations.values()].find((invitation) => invitation.tokenHash === tokenHash) ?? null,
    findPendingByEmail: async (email) =>
      [...invitations.values()].find((invitation) => invitation.email === email && invitation.status === 'pending') ??
      null,
    listByTenant: async (tenantId) =>
      [...invitations.values()].filter((invitation) => invitation.tenantId === tenantId),
    markAccepted: async () => undefined,
    addOrganizations: async () => undefined,
    listOrganizationIds: async () => [],
  };

  return {
    deps: {
      userRepository: {
        findByEmail: async (email: string) => (existingUserEmails.has(email) ? { email } : null),
      } as unknown as UserRepository,
      unsentRepository: {
        list: async () => [...unsentRows],
        delete: async (rowId: string) => {
          if (unsentDeleteFailureIds.has(rowId)) throw new Error(`unsent delete failed: ${rowId}`);
          const index = unsentRows.findIndex((row) => row.id === rowId);
          if (index >= 0) unsentRows.splice(index, 1);
        },
        markSent: async (rowId: string, sentAt: string) => {
          if (markSentFailureIds.has(rowId)) {
            markSentFailureIds.delete(rowId);
            throw new Error(`mark sent failed: ${rowId}`);
          }
          const index = unsentRows.findIndex((row) => row.id === rowId);
          const row = unsentRows[index];
          if (row) unsentRows[index] = { ...row, sentAt };
        },
      },
      invitationRepository,
      mail: {
        send: async (message: { to: string }) => {
          if (options?.blockedSendEmail === message.to && !blockedSendUsed) {
            blockedSendUsed = true;
            sendStartedResolve();
            await blockedSend;
          }
          if (sendFailureEmails.has(message.to)) throw new Error(`send failed: ${message.to}`);
          sentEmails.push(message.to);
        },
      },
      runtime: {
        nowIso: () => '2026-12-31T00:00:00.000Z',
        newId: () =>
          generatedInvitationIds[generatedInvitationIdIndex++] ?? `unused-invitation-${generatedInvitationIdIndex - 1}`,
        newSecret: () => `secret-${inserted.length + 1}`,
        hashSecret: async (secret: string) => `hash:${secret}`,
      },
      publicBaseUrl: 'https://example.com',
    },
    invitations,
    inserted,
    deletedInvitations,
    sentEmails,
    unsentRows,
    invitationRepository,
    sendStarted,
    releaseBlockedSend,
  };
};

describe('invitationDispatch', () => {
  it('keeps an insert failure unsent, processes later rows, and rejects after the batch', async () => {
    const fixture = createFixture({ insertFailureIds: ['invitation-1'] });

    await expect(invitationDispatch(fixture.deps)()).rejects.toThrow('insert failed: invitation-1');

    expect(fixture.sentEmails).toEqual(['second@example.com']);
    expect(fixture.unsentRows).toEqual([expect.objectContaining({ id: 'unsent-1', email: 'first@example.com' })]);
    expect(fixture.invitations.has('invitation-2')).toBe(true);
  });

  it('deletes the stored invitation after a send failure and keeps the unsent row', async () => {
    const fixture = createFixture({ sendFailureEmails: ['first@example.com'] });

    await expect(invitationDispatch(fixture.deps)()).rejects.toThrow('invitation mail failed');

    expect(fixture.invitations.size).toBe(1);
    expect(fixture.invitations.has('invitation-1')).toBe(false);
    expect(fixture.unsentRows).toEqual([expect.objectContaining({ id: 'unsent-1', email: 'first@example.com' })]);
    expect(fixture.sentEmails).toEqual(['second@example.com']);
  });

  it('collects an invitation delete failure, processes later rows, and keeps the failed row', async () => {
    const fixture = createFixture({
      invitationDeleteFailureIds: ['invitation-1'],
      sendFailureEmails: ['first@example.com'],
    });

    await expect(invitationDispatch(fixture.deps)()).rejects.toThrow('invitation mail failed');

    expect(fixture.sentEmails).toEqual(['second@example.com']);
    expect(fixture.deletedInvitations).toEqual(['invitation-1']);
    expect(fixture.unsentRows).toEqual([
      expect.objectContaining({ id: 'unsent-1', email: 'first@example.com', sentAt: null }),
    ]);
    expect(fixture.invitations.has('invitation-1')).toBe(true);
  });

  it('stores the invitation and removes the unsent row after a successful send', async () => {
    const fixture = createFixture();

    await invitationDispatch(fixture.deps)();

    expect(fixture.sentEmails).toEqual(['first@example.com', 'second@example.com']);
    expect(fixture.unsentRows).toEqual([]);
    expect(fixture.invitations.size).toBe(2);
    expect(fixture.deletedInvitations).toEqual([]);
  });

  it('does not send again when removing a sent row fails', async () => {
    const fixture = createFixture({ unsentDeleteFailureIds: ['unsent-1'] });

    await expect(invitationDispatch(fixture.deps)()).rejects.toThrow('unsent delete failed: unsent-1');

    const deliveredInvitation = fixture.invitations.get('invitation-1');
    if (!deliveredInvitation) throw new Error('delivered invitation was not stored');

    await expect(invitationDispatch(fixture.deps)()).rejects.toThrow('unsent delete failed: unsent-1');

    expect(fixture.sentEmails).toEqual(['first@example.com', 'second@example.com']);
    expect(fixture.invitations.get('invitation-1')).toEqual(deliveredInvitation);
    expect(fixture.unsentRows).toEqual([
      expect.objectContaining({ id: 'unsent-1', sentAt: '2026-12-31T00:00:00.000Z' }),
    ]);
  });

  it('does not send again when marking a delivered invitation sent fails', async () => {
    const fixture = createFixture({ markSentFailureIds: ['unsent-1'] });

    await expect(invitationDispatch(fixture.deps)()).rejects.toThrow('mark sent failed: unsent-1');

    const deliveredInvitation = fixture.invitations.get('invitation-1');
    if (!deliveredInvitation) throw new Error('delivered invitation was not stored');

    await invitationDispatch(fixture.deps)();

    expect(fixture.sentEmails).toEqual(['first@example.com', 'second@example.com']);
    expect(fixture.invitations.get('invitation-1')).toEqual(deliveredInvitation);
    expect(fixture.unsentRows).toEqual([]);
  });

  it('removes an unsent row when a different unexpired pending invitation exists', async () => {
    const existingInvitation: Invitation = {
      id: 'screen-invitation',
      tenantId: 'tenant-1',
      email: 'first@example.com',
      roleId: 'role-1',
      tokenHash: 'hash:screen-token',
      status: 'pending',
      expiresAt: '2027-01-03T00:00:00.000Z',
      createdAt: '2026-12-30T00:00:00.000Z',
    };
    const fixture = createFixture({ existingPendingInvitation: existingInvitation });

    await invitationDispatch(fixture.deps)();

    expect(fixture.sentEmails).toEqual(['second@example.com']);
    expect(fixture.unsentRows).toEqual([]);
    expect(fixture.invitations.get(existingInvitation.id)).toEqual(existingInvitation);
  });

  it('removes an unsent row when a user with that email exists', async () => {
    const fixture = createFixture({ existingUserEmails: ['first@example.com'] });

    await invitationDispatch(fixture.deps)();

    expect(fixture.sentEmails).toEqual(['second@example.com']);
    expect(fixture.unsentRows).toEqual([]);
    expect(fixture.invitations.has('unsent-1')).toBe(false);
  });

  it('keeps an interrupted invitation attempt working on the following run', async () => {
    const fixture = createFixture({ blockedSendEmail: 'first@example.com' });

    const interruptedRun = invitationDispatch(fixture.deps)();
    await fixture.sendStarted;
    const interruptedInvitation = fixture.inserted[0];
    if (!interruptedInvitation) throw new Error('interrupted invitation was not stored');

    try {
      await invitationDispatch(fixture.deps)();

      expect(fixture.sentEmails).toContain('first@example.com');
      expect(await fixture.invitationRepository.findByTokenHash(interruptedInvitation.tokenHash)).toEqual(
        expect.objectContaining({ status: 'pending' }),
      );
      expect(
        [...fixture.invitations.values()].filter(
          (invitation) => invitation.email === 'first@example.com' && invitation.status === 'pending',
        ),
      ).toHaveLength(2);
      expect(fixture.unsentRows).toEqual([]);
    } finally {
      fixture.releaseBlockedSend();
      await interruptedRun;
    }
  });
});
