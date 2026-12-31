import { describe, expect, it } from 'vitest';
import { auditActionLabel, auditTargetLabel } from './AuditActionLabel';

describe('audit labels', () => {
  it.each([
    ['organization.create', '組織を追加'],
    ['role.delete', 'ロールを削除'],
    ['tenant.suspend', 'テナントを停止'],
    ['tenant.resume', 'テナントを再開'],
  ])('labels the action %s in Japanese', (action, label) => {
    expect(auditActionLabel(action)).toBe(label);
  });

  it('keeps an unknown action code unchanged', () => {
    expect(auditActionLabel('future.action')).toBe('future.action');
  });

  it.each([
    ['organization', '組織'],
    ['role', 'ロール'],
    ['unknown', 'unknown'],
  ])('labels the target %s', (targetType, label) => {
    expect(auditTargetLabel(targetType)).toBe(label);
  });
});

describe('audit labels of every recorded operation', () => {
  it.each([
    'account.password.change',
    'account.update',
    'bot_profile.update',
    'call.recording.download',
    'call.recording.play',
    'call.transcript.view',
    'directoryImport.users.apply',
    'directoryImport.users.validate',
    'inquiry.answer.errorReport',
    'inquiry.assignee.update',
    'inquiry.delete',
    'inquiry.handoff.update',
    'invitation.accept',
    'invitation.create',
    'phone_line.update',
    'tenant_settings.update',
    'user.update',
    'web_widget.update',
  ])('shows %s in Japanese', (action) => {
    expect(auditActionLabel(action)).toMatch(/[ぁ-んァ-ヶ一-龠]/);
  });

  it.each([
    'bot_profile',
    'directory_import',
    'inquiry',
    'inquiry_call',
    'inquiry_message',
    'invitation',
    'phone_line',
    'web_widget',
    'user',
    'tenant',
    'directoryImport',
  ])('shows the target %s in Japanese', (targetType) => {
    expect(auditTargetLabel(targetType)).toMatch(/[ぁ-んァ-ヶ一-龠]/);
  });
});
