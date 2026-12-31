export const tenantStatusAction = (status: 'active' | 'suspended') =>
  status === 'active'
    ? { label: 'テナントを停止' as const, nextStatus: 'suspended' as const }
    : { label: 'テナントを再開' as const, nextStatus: 'active' as const };

export const tenantStatusLabel = (status: 'active' | 'suspended') => (status === 'active' ? '● 稼働中' : '● 停止中');
