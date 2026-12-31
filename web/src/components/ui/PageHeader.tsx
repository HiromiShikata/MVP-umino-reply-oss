import type { ReactNode } from 'react';

export const PageHeader = ({ title, actions }: { readonly title: string; readonly actions?: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-4">
    <h1 className="text-2xl font-bold">{title}</h1>
    {actions}
  </div>
);
