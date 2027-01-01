import type { Session } from '../../entity/session/Session';
import type { User } from '../../entity/user/User';
import { isSignInThrottled, signInFailureWindowStart } from '../../policy/SignInThrottle';
import { ABSENT_ACCOUNT_PASSWORD_HASH, type PasswordHasherPort } from '../adapter-interface/PasswordHasherPort';
import type { RuntimePort } from '../adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../adapter-interface/repository/AuditLogRepository';
import type { SessionRepository } from '../adapter-interface/repository/SessionRepository';
import type { SignInFailureRepository } from '../adapter-interface/repository/SignInFailureRepository';
import type { TenantRepository } from '../adapter-interface/repository/TenantRepository';
import type { UserRepository } from '../adapter-interface/repository/UserRepository';
import { auditLogAppend } from '../audit-log/AuditLogAppend';
import { failure, type Result, success } from '../Result';

export const SESSION_LIFETIME_HOURS = 12;

export interface SessionCreateDeps {
  readonly userRepository: UserRepository;
  readonly signInFailureRepository: SignInFailureRepository;
  readonly sessionRepository: SessionRepository;
  readonly tenantRepository: TenantRepository;
  readonly auditLogRepository: AuditLogRepository;
  readonly passwordHasher: PasswordHasherPort;
  readonly runtime: RuntimePort;
}

export interface SessionCreated {
  readonly token: string;
  readonly expiresAt: string;
  readonly user: User;
}

const addHours = (iso: string, hours: number): string =>
  new Date(Date.parse(iso) + hours * 60 * 60 * 1000).toISOString();

export const sessionCreate =
  (deps: SessionCreateDeps) =>
  async (email: string, password: string, clientAddress: string): Promise<Result<SessionCreated>> => {
    const normalizedEmail = email.trim().toLowerCase();
    const audit = auditLogAppend({ auditLogRepository: deps.auditLogRepository, runtime: deps.runtime });
    const attempt = {
      id: deps.runtime.newId(),
      email: normalizedEmail,
      clientAddress,
      occurredAt: deps.runtime.nowIso(),
    };
    const windowStart = signInFailureWindowStart(attempt.occurredAt);
    await deps.signInFailureRepository.deleteOccurredBefore(normalizedEmail, windowStart);
    await deps.signInFailureRepository.insert(attempt);
    const recent = await deps.signInFailureRepository.listByEmailSince(normalizedEmail, windowStart);
    if (
      isSignInThrottled(
        recent.filter((entry) => entry.id !== attempt.id),
        clientAddress,
      )
    ) {
      await deps.signInFailureRepository.deleteById(attempt.id);
      return failure({ code: 'too_many_requests' });
    }
    const credential = await deps.userRepository.findCredentialByEmail(normalizedEmail);
    const passwordMatches = await deps.passwordHasher.verify(
      password,
      credential?.passwordHash ?? ABSENT_ACCOUNT_PASSWORD_HASH,
    );
    if (!credential || !passwordMatches) {
      await audit({
        tenantId: credential?.user.tenantId ?? null,
        actorUserId: credential?.user.id ?? null,
        action: 'session.create',
        targetType: 'user',
        targetId: credential?.user.id ?? null,
        result: 'failure',
      });
      return failure({ code: 'invalid_credentials' });
    }
    const { user } = credential;
    const tenant = user.tenantId === null ? null : await deps.tenantRepository.findById(user.tenantId);
    const blocked = user.status !== 'active' || (tenant !== null && tenant.status !== 'active');
    if (blocked) {
      await audit({
        tenantId: user.tenantId,
        actorUserId: user.id,
        action: 'session.create',
        targetType: 'user',
        targetId: user.id,
        result: 'failure',
      });
      return failure({ code: 'invalid_credentials' });
    }
    await deps.signInFailureRepository.deleteByEmailAndClientAddress(normalizedEmail, clientAddress);
    const token = deps.runtime.newSecret();
    const now = deps.runtime.nowIso();
    const session: Session = {
      tokenHash: await deps.runtime.hashSecret(token),
      userId: user.id,
      expiresAt: addHours(now, SESSION_LIFETIME_HOURS),
      createdAt: now,
    };
    await deps.sessionRepository.insert(session);
    await audit({
      tenantId: user.tenantId,
      actorUserId: user.id,
      action: 'session.create',
      targetType: 'user',
      targetId: user.id,
      result: 'success',
    });
    return success({ token, expiresAt: session.expiresAt, user });
  };
