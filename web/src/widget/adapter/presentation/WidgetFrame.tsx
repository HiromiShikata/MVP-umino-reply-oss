import type { ReactNode } from 'react';

export const WidgetFrame = ({ children }: { readonly children: ReactNode }) => (
  <div className="flex h-dvh items-stretch justify-end bg-page sm:p-6">
    <div className="flex h-full w-full flex-col overflow-hidden bg-surface sm:w-[380px] sm:rounded-xl sm:border sm:border-line sm:shadow-md">
      {children}
    </div>
  </div>
);
