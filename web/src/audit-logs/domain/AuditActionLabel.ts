const ACTION_LABELS: Readonly<Record<string, string>> = {
  'session.create': 'ログイン',
  'session.delete': 'ログアウト',
  'account.password.change': 'パスワードを変更',
  'account.update': 'アカウントを変更',
  'bot_profile.update': 'ボットの設定を変更',
  'call.recording.download': '録音をダウンロード',
  'call.recording.play': '録音を再生',
  'call.transcript.view': '文字起こしを閲覧',
  'directoryImport.users.apply': '利用者を取込',
  'directoryImport.users.validate': '利用者のCSVを確認',
  'inquiry.answer.errorReport': '回答の誤りを報告',
  'inquiry.assignee.update': '担当者を変更',
  'inquiry.delete': '問い合わせを削除',
  'inquiry.handoff.update': '対応の状態を変更',
  'invitation.accept': '招待から参加',
  'invitation.create': '利用者を招待',
  'phone_line.update': '電話の設定を変更',
  'tenant_settings.update': '会社の設定を変更',
  'user.update': '利用者を変更',
  'web_widget.update': 'Web の設定を変更',
  'organization.create': '組織を追加',
  'organization.update': '組織を変更',
  'organization.delete': '組織を削除',
  'directoryImport.organizations.validate': '組織のCSVを確認',
  'directoryImport.organizations.apply': '組織を取込',
  'role.create': 'ロールを作成',
  'role.update': 'ロールを変更',
  'role.delete': 'ロールを削除',
  'tenant.create': 'テナントを作成',
  'tenant.suspend': 'テナントを停止',
  'tenant.resume': 'テナントを再開',
  'tenant.ownerInvitation.resend': 'Owner の招待を送り直し',
};

export const AUDIT_ACTIONS = Object.keys(ACTION_LABELS);

const TARGET_LABELS: Readonly<Record<string, string>> = {
  user: '利用者',
  organization: '組織',
  role: 'ロール',
  tenant: 'テナント',
  directoryImport: '取込',
  bot_profile: 'ボットの設定',
  directory_import: '取込',
  inquiry: '問い合わせ',
  inquiry_call: '通話',
  inquiry_message: '回答',
  invitation: '招待',
  phone_line: '電話の設定',
  web_widget: 'Web の設定',
};

export const auditActionLabel = (action: string): string => ACTION_LABELS[action] ?? action;

export const auditTargetLabel = (targetType: string): string => TARGET_LABELS[targetType] ?? targetType;
