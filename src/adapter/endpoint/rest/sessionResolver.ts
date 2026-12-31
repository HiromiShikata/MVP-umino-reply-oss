import { sessionResolve } from '../../../domain/usecase/session/SessionResolve';
import { d1RoleRepository } from '../../repository/d1/D1RoleRepository';
import { d1SessionRepository } from '../../repository/d1/D1SessionRepository';
import { d1TenantRepository } from '../../repository/d1/D1TenantRepository';
import type { HandlerDependencies } from './handlerSupport';

export const sessionResolver = ({ sql, runtime }: HandlerDependencies) =>
  sessionResolve({
    sessionRepository: d1SessionRepository(sql),
    roleRepository: d1RoleRepository(sql),
    tenantRepository: d1TenantRepository(sql),
    runtime,
  });
