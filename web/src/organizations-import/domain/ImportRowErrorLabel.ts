export const importStatusLabel = (status: 'validated' | 'applied' | 'rejected'): string =>
  ({ validated: '検証済み', applied: '適用済み', rejected: '却下' })[status];
