import type { Context } from 'hono';
import type { ApiSessionUser } from '../../../contract/v1/dto';
import type { GoogleIdTokenVerifier } from '../../../domain/usecase/adapter-interface/GoogleIdTokenVerifier';
import type { MailPort } from '../../../domain/usecase/adapter-interface/MailPort';
import type { PasswordHasherPort } from '../../../domain/usecase/adapter-interface/PasswordHasherPort';
import type { RuntimePort } from '../../../domain/usecase/adapter-interface/RuntimePort';
import type { AuditLogRepository } from '../../../domain/usecase/adapter-interface/repository/AuditLogRepository';
import type { DirectoryImportRepository } from '../../../domain/usecase/adapter-interface/repository/DirectoryImportRepository';
import type { InvitationRepository } from '../../../domain/usecase/adapter-interface/repository/InvitationRepository';
import type { OrganizationRepository } from '../../../domain/usecase/adapter-interface/repository/OrganizationRepository';
import type { RoleRepository } from '../../../domain/usecase/adapter-interface/repository/RoleRepository';
import type { SessionRepository } from '../../../domain/usecase/adapter-interface/repository/SessionRepository';
import type { TenantRepository } from '../../../domain/usecase/adapter-interface/repository/TenantRepository';
import type { UserOrganizationRepository } from '../../../domain/usecase/adapter-interface/repository/UserOrganizationRepository';
import type { UserRepository } from '../../../domain/usecase/adapter-interface/repository/UserRepository';
import type { UserViewableOrganizationRepository } from '../../../domain/usecase/adapter-interface/repository/UserViewableOrganizationRepository';
import type { ResolvedSession } from '../../../domain/usecase/session/SessionResolve';
import { d1AuditLogRepository } from '../../repository/d1/D1AuditLogRepository';
import { d1DirectoryImportRepository } from '../../repository/d1/D1DirectoryImportRepository';
import { d1InvitationRepository } from '../../repository/d1/D1InvitationRepository';
import { d1OrganizationRepository } from '../../repository/d1/D1OrganizationRepository';
import { d1RoleRepository } from '../../repository/d1/D1RoleRepository';
import { d1SessionRepository } from '../../repository/d1/D1SessionRepository';
import { d1TenantRepository } from '../../repository/d1/D1TenantRepository';
import { d1UserOrganizationRepository } from '../../repository/d1/D1UserOrganizationRepository';
import { d1UserRepository } from '../../repository/d1/D1UserRepository';
import { d1UserViewableOrganizationRepository } from '../../repository/d1/D1UserViewableOrganizationRepository';
import type { AppBindings } from './AppContext';
import { type HandlerDependencies, type parseJson as ParseJsonFn, parseJson } from './handlerSupport';
import { sessionResolver } from './sessionResolver';
import { sessionUserView } from './sessionUserView';

export type RestHandler = (c: Context<AppBindings>) => Promise<Response>;
export type ParseJson = typeof ParseJsonFn;

export interface RestHandlerDependencies {
  readonly runtime: RuntimePort;
  readonly passwordHasher: PasswordHasherPort;
  readonly userRepository: UserRepository;
  readonly roleRepository: RoleRepository;
  readonly organizationRepository: OrganizationRepository;
  readonly userOrganizationRepository: UserOrganizationRepository;
  readonly userViewableOrganizationRepository: UserViewableOrganizationRepository;
  readonly invitationRepository: InvitationRepository;
  readonly directoryImportRepository: DirectoryImportRepository;
  readonly auditLogRepository: AuditLogRepository;
  readonly sessionRepository: SessionRepository;
  readonly tenantRepository: TenantRepository;
  readonly googleIdTokenVerifier?: GoogleIdTokenVerifier;
  readonly mail?: MailPort;
  readonly googleClientId?: string;
  readonly secureCookies: boolean;
  readonly publicBaseUrl: string;
  readonly productName?: string;
  readonly invitationCreatedAt?: string;
  readonly parseJson: ParseJson;
  readonly requireSession: (c: Context<AppBindings>) => ResolvedSession | null;
  readonly resolve: (token: string) => Promise<ResolvedSession | null>;
  readonly sessionUserView: (session: ResolvedSession) => Promise<ApiSessionUser>;
}

export const requireSession = (c: Context<AppBindings>): ResolvedSession | null => c.get('session');

export const buildRestDependencies = (base: HandlerDependencies): RestHandlerDependencies => {
  const { sql } = base;
  return {
    runtime: base.runtime,
    passwordHasher: base.passwordHasher,
    userRepository: d1UserRepository(sql),
    roleRepository: d1RoleRepository(sql),
    organizationRepository: d1OrganizationRepository(sql),
    userOrganizationRepository: d1UserOrganizationRepository(sql),
    userViewableOrganizationRepository: d1UserViewableOrganizationRepository(sql),
    invitationRepository: d1InvitationRepository(sql),
    directoryImportRepository: d1DirectoryImportRepository(sql),
    auditLogRepository: d1AuditLogRepository(sql),
    sessionRepository: d1SessionRepository(sql),
    tenantRepository: d1TenantRepository(sql),
    googleIdTokenVerifier: base.googleIdTokenVerifier,
    mail: base.mail,
    googleClientId: base.googleClientId,
    secureCookies: base.secureCookies,
    publicBaseUrl: base.publicBaseUrl,
    productName: base.productName,
    invitationCreatedAt: base.invitationCreatedAt,
    parseJson,
    requireSession,
    resolve: sessionResolver(base),
    sessionUserView: sessionUserView(sql),
  };
};
