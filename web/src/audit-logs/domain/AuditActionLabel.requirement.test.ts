import { describe, expect, it } from 'vitest';
import { auditActionLabel, auditTargetLabel } from './AuditActionLabel';

describe('recorded audit operations are Japanese labels', () => {
  it('labels every operation recorded by the server', () => {
    const recordedOperations = [
      ['session.create', 'ログイン'],
      ['session.delete', 'ログアウト'],
      ['account.password.change', 'パスワードを変更'],
      ['account.update', 'アカウントを変更'],
      ['bot_profile.update', 'ボットの設定を変更'],
      ['call.recording.download', '録音をダウンロード'],
      ['call.recording.play', '録音を再生'],
      ['call.transcript.view', '文字起こしを閲覧'],
      ['directoryImport.users.apply', '利用者を取込'],
      ['directoryImport.users.validate', '利用者のCSVを確認'],
      ['inquiry.answer.errorReport', '回答の誤りを報告'],
      ['inquiry.assignee.update', '担当者を変更'],
      ['inquiry.delete', '問い合わせを削除'],
      ['inquiry.handoff.update', '対応の状態を変更'],
      ['invitation.accept', '招待から参加'],
      ['invitation.create', '利用者を招待'],
      ['phone_line.update', '電話の設定を変更'],
      ['tenant_settings.update', '会社の設定を変更'],
      ['user.update', '利用者を変更'],
      ['web_widget.update', 'Web の設定を変更'],
      ['organization.create', '組織を追加'],
      ['organization.update', '組織を変更'],
      ['organization.delete', '組織を削除'],
      ['directoryImport.organizations.validate', '組織のCSVを確認'],
      ['directoryImport.organizations.apply', '組織を取込'],
      ['role.create', 'ロールを作成'],
      ['role.update', 'ロールを変更'],
      ['role.delete', 'ロールを削除'],
      ['tenant.create', 'テナントを作成'],
      ['tenant.suspend', 'テナントを停止'],
      ['tenant.resume', 'テナントを再開'],
      ['tenant.ownerInvitation.resend', 'Owner の招待を送り直し'],
      ['knowledge.audience.change', '回答情報の対象を変更'],
      ['callerCompany.create', '会社を追加'],
      ['callerCompany.update', '会社を変更'],
      ['callerCompany.delete', '会社を削除'],
      ['industry.create', '業種を追加'],
      ['industry.update', '業種を変更'],
      ['industry.delete', '業種を削除'],
    ] as const;

    for (const [operation, label] of recordedOperations) {
      expect(auditActionLabel(operation)).toBe(label);
      expect(auditActionLabel(operation)).not.toBe(operation);
    }
  });

  it.each([
    ['caller_company', '会社'],
    ['industry', '業種'],
    ['knowledge_document', '回答情報'],
  ] as const)('labels the target type %s in Japanese', (targetType, label) => {
    expect(auditTargetLabel(targetType)).toBe(label);
  });
});
