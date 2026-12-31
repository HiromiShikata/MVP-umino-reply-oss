import { describe, expect, it } from 'vitest';
import { createFixtureDatabase } from '../../../adapter/endpoint/rest/testing/AppFixture';
import { d1InvitationRepository } from '../../../adapter/repository/d1/D1InvitationRepository';
import { d1UnsentInvitationRepository } from '../../../adapter/repository/d1/D1UnsentInvitationRepository';
import { d1UserRepository } from '../../../adapter/repository/d1/D1UserRepository';
import { nodeSqliteClient } from '../../../adapter/repository/sqlite/NodeSqliteClient';
import type { Invitation } from '../../entity/invitation/Invitation';
import type { MailMessage, MailPort } from '../adapter-interface/MailPort';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { InvitationRepository } from '../adapter-interface/repository/InvitationRepository';
import type { UnsentInvitationRepository } from '../adapter-interface/repository/UnsentInvitationRepository';
import { invitationDispatch } from './InvitationDispatch';

const NOW = '2026-12-31T00:00:00.000Z';
const TOKEN_PATTERN = /\/invitations\/([^\s]+)/;

type DispatchFixture = Awaited<ReturnType<typeof createDispatchFixture>>;

const tokenOf = (message: MailMessage): string => {
  const token = TOKEN_PATTERN.exec(message.body)?.[1];
  if (!token) throw new Error('invitation token was not included in the mail');
  return token;
};

const createDispatchFixture = async (emails: string[] = ['first@example.test', 'second@example.test']) => {
  const { db } = await createFixtureDatabase();
  for (const [index, email] of emails.entries()) {
    db.prepare(
      'INSERT INTO unsent_invitations (id, tenant_id, email, role_id, created_at, sent_at) VALUES (?, ?, ?, ?, ?, NULL)',
    ).run(`unsent-${index + 1}`, 'tenant-sample-kobo', email, 'role-owner-sample-kobo', NOW);
  }
  const sql = nodeSqliteClient(db);
  const invitationRepository = d1InvitationRepository(sql);
  const unsentRepository = d1UnsentInvitationRepository(sql);
  const userRepository = d1UserRepository(sql);
  const attemptedMessages: MailMessage[] = [];
  const mailedMessages: MailMessage[] = [];
  const failureEmails = new Set<string>();
  let invitationId = 0;
  let secretId = 0;
  const runtime: RuntimePort = {
    nowIso: () => NOW,
    newId: () => `invitation-${++invitationId}`,
    newSecret: () => `token-${++secretId}`,
    hashSecret: async (secret) => `hash:${secret}`,
  };
  const mail: MailPort = {
    send: async (message) => {
      attemptedMessages.push(message);
      if (failureEmails.has(message.to)) throw new Error(`send failed: ${message.to}`);
      mailedMessages.push(message);
    },
  };
  const deps = {
    userRepository,
    unsentRepository,
    invitationRepository,
    mail,
    runtime,
    publicBaseUrl: 'https://reply.example.test',
  };
  return {
    db,
    deps,
    invitationRepository,
    unsentRepository,
    attemptedMessages,
    mailedMessages,
    failureEmails,
    tokenOf,
  };
};

const assertWorkingLinks = async (fixture: DispatchFixture, messages: MailMessage[]) => {
  for (const message of messages) {
    const token = fixture.tokenOf(message);
    const invitation = await fixture.invitationRepository.findByTokenHash(`hash:${token}`);
    expect(invitation).toEqual(expect.objectContaining({ email: message.to, status: 'pending' }));
  }
};

describe('invitationDispatch with a local D1 database', () => {
  it('processes later rows when inserting an invitation fails before writing', async () => {
    const fixture = await createDispatchFixture();
    const repository = fixture.invitationRepository;
    let failed = true;
    const invitationRepository: InvitationRepository = {
      ...repository,
      insert: async (invitation) => {
        if (failed && invitation.email === 'first@example.test') {
          failed = false;
          throw new Error('insert failed before write');
        }
        await repository.insert(invitation);
      },
    };

    await expect(invitationDispatch({ ...fixture.deps, invitationRepository })()).rejects.toThrow(
      'insert failed before write',
    );
    expect(fixture.mailedMessages.map((message) => message.to)).toEqual(['second@example.test']);
    await invitationDispatch(fixture.deps)();
    await assertWorkingLinks(fixture, fixture.mailedMessages);
  });

  it('keeps a row written before the dispatch is cut and sends it on the following run', async () => {
    const fixture = await createDispatchFixture();
    const repository = fixture.invitationRepository;
    let failed = true;
    const invitationRepository: InvitationRepository = {
      ...repository,
      insert: async (invitation) => {
        await repository.insert(invitation);
        if (failed && invitation.email === 'first@example.test') {
          failed = false;
          throw new Error('dispatch cut after insert');
        }
      },
    };

    await expect(invitationDispatch({ ...fixture.deps, invitationRepository })()).rejects.toThrow(
      'dispatch cut after insert',
    );
    expect(fixture.attemptedMessages).toHaveLength(1);
    await invitationDispatch(fixture.deps)();
    expect(fixture.mailedMessages.map((message) => message.to)).toEqual(['second@example.test', 'first@example.test']);
    await assertWorkingLinks(fixture, fixture.mailedMessages);
  });

  it('deletes a known-failed mail invitation and reports the failure', async () => {
    const fixture = await createDispatchFixture();
    fixture.failureEmails.add('first@example.test');

    await expect(invitationDispatch(fixture.deps)()).rejects.toThrow('invitation mail failed');
    const attemptedMessage = fixture.attemptedMessages[0];
    if (!attemptedMessage) throw new Error('failed mail was not attempted');
    expect(await fixture.invitationRepository.findByTokenHash(`hash:${fixture.tokenOf(attemptedMessage)}`)).toBeNull();
    await assertWorkingLinks(fixture, fixture.mailedMessages);
  });

  it('sends a new working link when a known-failed invitation cannot be deleted', async () => {
    const fixture = await createDispatchFixture();
    fixture.failureEmails.add('first@example.test');
    const repository = fixture.invitationRepository;
    let deleteFailed = true;
    const invitationRepository: InvitationRepository = {
      ...repository,
      delete: async (id) => {
        if (deleteFailed) {
          deleteFailed = false;
          throw new Error(`delete failed: ${id}`);
        }
        await repository.delete(id);
      },
    };

    await expect(invitationDispatch({ ...fixture.deps, invitationRepository })()).rejects.toThrow();
    fixture.failureEmails.clear();
    await invitationDispatch(fixture.deps)();
    await assertWorkingLinks(fixture, fixture.mailedMessages);
  });

  it('keeps the mailed link when marking the unsent row sent fails', async () => {
    const fixture = await createDispatchFixture(['first@example.test']);
    const repository = fixture.unsentRepository;
    let markSentFailed = true;
    const unsentRepository: UnsentInvitationRepository = {
      ...repository,
      markSent: async (id, sentAt) => {
        if (markSentFailed) {
          markSentFailed = false;
          throw new Error(`mark sent failed: ${id}`);
        }
        await repository.markSent(id, sentAt);
      },
    };

    await expect(invitationDispatch({ ...fixture.deps, unsentRepository })()).rejects.toThrow('mark sent failed');
    await invitationDispatch(fixture.deps)();
    expect(fixture.mailedMessages).toHaveLength(1);
    await assertWorkingLinks(fixture, fixture.mailedMessages);
  });

  it('does not send a second mail when unsent deletion fails after markSent', async () => {
    const fixture = await createDispatchFixture(['first@example.test']);
    const repository = fixture.unsentRepository;
    let deleteFailed = true;
    const unsentRepository: UnsentInvitationRepository = {
      ...repository,
      delete: async (id) => {
        if (deleteFailed) {
          deleteFailed = false;
          throw new Error(`unsent delete failed: ${id}`);
        }
        await repository.delete(id);
      },
    };

    await expect(invitationDispatch({ ...fixture.deps, unsentRepository })()).rejects.toThrow('unsent delete failed');
    await invitationDispatch(fixture.deps)();
    expect(fixture.mailedMessages).toHaveLength(1);
    await assertWorkingLinks(fixture, fixture.mailedMessages);
  });

  it('keeps the first link when both markSent and unsent deletion fail', async () => {
    const fixture = await createDispatchFixture(['first@example.test']);
    const unsentRepository = fixture.unsentRepository;
    let markSentFailed = true;
    let deleteFailed = true;
    const failingUnsentRepository: UnsentInvitationRepository = {
      ...unsentRepository,
      markSent: async (id, sentAt) => {
        if (markSentFailed) {
          markSentFailed = false;
          throw new Error(`mark sent failed: ${id}`);
        }
        await unsentRepository.markSent(id, sentAt);
      },
      delete: async (id) => {
        if (deleteFailed) {
          deleteFailed = false;
          throw new Error(`unsent delete failed: ${id}`);
        }
        await unsentRepository.delete(id);
      },
    };

    await expect(
      invitationDispatch({ ...fixture.deps, unsentRepository: failingUnsentRepository })(),
    ).rejects.toThrow();
    await invitationDispatch(fixture.deps)();
    expect(fixture.mailedMessages).toHaveLength(2);
    await assertWorkingLinks(fixture, fixture.mailedMessages);
  });

  it.each([false, true])(
    'keeps the second link after overlapping runs when the first send %s',
    async (firstSendFails) => {
      const fixture = await createDispatchFixture(['first@example.test']);
      let firstSend = true;
      let releaseFirstSend: () => void = () => undefined;
      let firstSendStartedResolve: () => void = () => undefined;
      const firstSendStarted = new Promise<void>((resolve) => {
        firstSendStartedResolve = resolve;
      });
      const release = new Promise<void>((resolve) => {
        releaseFirstSend = resolve;
      });
      const mail: MailPort = {
        send: async (message) => {
          fixture.attemptedMessages.push(message);
          if (firstSend) {
            firstSend = false;
            firstSendStartedResolve();
            await release;
            if (firstSendFails) throw new Error('first send failed');
          }
          fixture.mailedMessages.push(message);
        },
      };

      const firstRun = invitationDispatch({ ...fixture.deps, mail })();
      await firstSendStarted;
      const secondRun = invitationDispatch({ ...fixture.deps, mail })();
      await secondRun;
      const secondRunMessage = fixture.mailedMessages.at(-1);
      if (!secondRunMessage) throw new Error('second run did not mail an invitation');
      releaseFirstSend();
      if (firstSendFails) await expect(firstRun).rejects.toThrow('invitation mail failed');
      else await firstRun;
      await assertWorkingLinks(fixture, [secondRunMessage]);
    },
  );

  it('marks every other pending invitation for the accepted email as accepted', async () => {
    const fixture = await createDispatchFixture([]);
    const accepted: Invitation = {
      id: 'accepted-invitation',
      tenantId: 'tenant-sample-kobo',
      email: 'same@example.test',
      roleId: 'role-owner-sample-kobo',
      tokenHash: 'hash:accepted',
      status: 'pending',
      expiresAt: '2027-01-03T00:00:00.000Z',
      createdAt: NOW,
    };
    const other: Invitation = { ...accepted, id: 'other-invitation', tokenHash: 'hash:other' };
    const unrelated: Invitation = {
      ...accepted,
      id: 'unrelated-invitation',
      email: 'other@example.test',
      tokenHash: 'hash:unrelated',
    };
    await fixture.invitationRepository.insert(accepted);
    await fixture.invitationRepository.insert(other);
    await fixture.invitationRepository.insert(unrelated);

    await fixture.invitationRepository.markAccepted(accepted.id);

    expect(await fixture.invitationRepository.findByTokenHash(accepted.tokenHash)).toEqual(
      expect.objectContaining({ status: 'accepted' }),
    );
    expect(await fixture.invitationRepository.findByTokenHash(other.tokenHash)).toEqual(
      expect.objectContaining({ status: 'accepted' }),
    );
    expect(await fixture.invitationRepository.findByTokenHash(unrelated.tokenHash)).toEqual(
      expect.objectContaining({ status: 'pending' }),
    );
  });
});
