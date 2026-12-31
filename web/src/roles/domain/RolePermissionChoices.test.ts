import { describe, expect, it } from 'vitest';
import { PERMISSIONS } from '../../../../src/domain/entity/permission/Permission';
import { permissionChoicesFor } from './RolePermissionChoices';

describe('RolePermissionChoices', () => {
  it('returns the canonical permission choices for editable and fixed roles', () => {
    const cases = [
      {
        name: 'marks held permissions selectable and selected permissions selected',
        run: () => permissionChoicesFor(PERMISSIONS, ['InquiryHandling', 'AuditLogViewing'], { kind: 'custom' }),
        expected: PERMISSIONS.map((permission) => ({
          permission,
          selected: permission === 'InquiryHandling' || permission === 'AuditLogViewing',
          selectable: true,
        })),
      },
      {
        name: 'disables a permission the actor does not hold',
        run: () => permissionChoicesFor(['InquiryHandling', 'RoleManagement'], ['RoleManagement'], { kind: 'custom' }),
        expected: PERMISSIONS.map((permission) => ({
          permission,
          selected: permission === 'RoleManagement',
          selectable: permission === 'InquiryHandling' || permission === 'RoleManagement',
        })),
      },
      {
        name: 'keeps an unheld selected permission selected but not selectable',
        run: () => permissionChoicesFor(['InquiryHandling'], ['RoleManagement'], { kind: 'custom' }),
        expected: PERMISSIONS.map((permission) => ({
          permission,
          selected: permission === 'RoleManagement',
          selectable: permission === 'InquiryHandling',
        })),
      },
      {
        name: 'disables every choice for an owner role',
        run: () => permissionChoicesFor(PERMISSIONS, PERMISSIONS, { kind: 'owner' }),
        expected: PERMISSIONS.map((permission) => ({ permission, selected: true, selectable: false })),
      },
      {
        name: 'disables every choice for a superAdmin role',
        run: () => permissionChoicesFor(PERMISSIONS, [], { kind: 'superAdmin' }),
        expected: PERMISSIONS.map((permission) => ({ permission, selected: false, selectable: false })),
      },
    ] satisfies Array<{ name: string; run: () => unknown; expected: unknown }>;

    for (const testCase of cases) {
      expect(testCase.run(), testCase.name).toEqual(testCase.expected);
    }
  });
});
