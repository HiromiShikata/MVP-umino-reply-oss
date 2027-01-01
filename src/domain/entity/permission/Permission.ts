export const PERMISSIONS = [
  'InquiryHandling',
  'CallRecordManagement',
  'KnowledgeManagement',
  'UserOrganizationManagement',
  'RoleManagement',
  'ResponseSettings',
  'AuditLogViewing',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const isPermission = (value: string): value is Permission => (PERMISSIONS as readonly string[]).includes(value);
