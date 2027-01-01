import type { ReactNode } from 'react';

export const EmptyState = ({ icon, title }: { readonly icon: ReactNode; readonly title: string }) => (
  <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line bg-surface p-10 text-muted">
    {icon}
    <p className="text-base font-medium">{title}</p>
  </div>
);
