import type { LucideIcon } from '@/shared/presentation/LucideIcons';
import {
  BookOpen,
  Building2,
  History,
  MessageSquare,
  Phone,
  Settings2,
  Shield,
  Users,
} from '@/shared/presentation/LucideIcons';
import type { Permission } from '../../../../src/domain/entity/permission/Permission';

export interface NavigationItem {
  readonly path: string;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly permission?: Permission;
}

export const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  { path: '/inquiries', label: '問い合わせ', icon: MessageSquare, permission: 'InquiryHandling' },
  { path: '/calls', label: '通話', icon: Phone, permission: 'CallRecordManagement' },
  { path: '/knowledge', label: '回答情報', icon: BookOpen, permission: 'KnowledgeManagement' },
  { path: '/caller-companies', label: '会社と業種', icon: Building2, permission: 'KnowledgeManagement' },
  { path: '/users', label: '利用者', icon: Users, permission: 'UserOrganizationManagement' },
  { path: '/organizations', label: '組織', icon: Building2, permission: 'UserOrganizationManagement' },
  { path: '/roles', label: 'ロール', icon: Shield, permission: 'RoleManagement' },
  { path: '/audit-logs', label: '操作記録', icon: History, permission: 'AuditLogViewing' },
  { path: '/settings/tenant', label: '設定', icon: Settings2, permission: 'ResponseSettings' },
  { path: '/admin/tenants', label: 'テナント', icon: Building2 },
];

export const BOTTOM_NAVIGATION_PATHS: readonly string[] = ['/inquiries', '/calls', '/knowledge', '/users'];

export const isTenantScreenPath = (pathname: string) => pathname !== '/account' && !pathname.startsWith('/admin/');
