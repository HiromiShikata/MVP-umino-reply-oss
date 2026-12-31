import { describe, expect, it } from 'vitest';
import type { Permission } from '../entity/permission/Permission';
import { holdsAllPermissions } from './PermissionSubset';

describe('holdsAllPermissions', () => {
  it.each([
    [
      'an owner permission set contains every requested permission',
      ['InquiryHandling', 'RoleManagement'],
      ['RoleManagement'],
      true,
    ],
    ['a missing permission is refused', ['InquiryHandling'], ['RoleManagement'], false],
    ['an empty request is held by any actor', ['InquiryHandling'], [], true],
  ] as [string, Permission[], Permission[], boolean][])('%s', (_name, held, wanted, expected) => {
    expect(holdsAllPermissions(held, wanted)).toBe(expected);
  });
});
