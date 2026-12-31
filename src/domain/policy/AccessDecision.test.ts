import { describe, expect, it } from 'vitest';
import type { Permission } from '../entity/permission/Permission';
import type { RoleKind } from '../entity/role/Role';
import { type AccessRequirement, decideTenantAccess } from './AccessDecision';
import type { AuthenticatedActor } from './AuthenticatedActor';

const TENANT_A = 'tenant-a';
const TENANT_B = 'tenant-b';

const actor = (roleKind: RoleKind, tenantId: string | null, permissions: Permission[] = []): AuthenticatedActor => ({
  userId: 'user-1',
  tenantId,
  roleKind,
  permissions,
});

const SIGNED_IN: AccessRequirement = { kind: 'signedIn' };
const SUPER_ADMIN_ONLY: AccessRequirement = { kind: 'superAdmin' };
const INQUIRY: AccessRequirement = { kind: 'permission', permission: 'InquiryHandling' };

describe('decideTenantAccess', () => {
  it.each<[string, AuthenticatedActor, string, AccessRequirement, 'allowed' | 'notFound' | 'forbidden']>([
    ['owner reads own tenant', actor('owner', TENANT_A), TENANT_A, INQUIRY, 'allowed'],
    ['owner of another tenant gets 404', actor('owner', TENANT_A), TENANT_B, INQUIRY, 'notFound'],
    [
      'signed-in staff of another tenant gets 404',
      actor('custom', TENANT_A, ['InquiryHandling']),
      TENANT_B,
      SIGNED_IN,
      'notFound',
    ],
    ['custom role with the permission', actor('custom', TENANT_A, ['InquiryHandling']), TENANT_A, INQUIRY, 'allowed'],
    [
      'custom role without the permission',
      actor('custom', TENANT_A, ['RoleManagement']),
      TENANT_A,
      INQUIRY,
      'forbidden',
    ],
    ['custom role with no permission at all', actor('custom', TENANT_A), TENANT_A, SIGNED_IN, 'allowed'],
    ['SuperAdmin gets 403 for tenant inquiries', actor('superAdmin', null), TENANT_A, INQUIRY, 'forbidden'],
    ['SuperAdmin gets 403 for signed-in tenant content', actor('superAdmin', null), TENANT_A, SIGNED_IN, 'forbidden'],
    ['SuperAdmin reaches a superAdmin-only endpoint', actor('superAdmin', null), TENANT_A, SUPER_ADMIN_ONLY, 'allowed'],
    ['owner gets 403 on a superAdmin-only endpoint', actor('owner', TENANT_A), TENANT_A, SUPER_ADMIN_ONLY, 'forbidden'],
    [
      'custom role gets 403 on a superAdmin-only endpoint',
      actor('custom', TENANT_A, ['InquiryHandling']),
      TENANT_A,
      SUPER_ADMIN_ONLY,
      'forbidden',
    ],
  ])('%s', (_name, who, tenantId, requirement, expected) => {
    expect(decideTenantAccess(who, tenantId, requirement)).toBe(expected);
  });
});
