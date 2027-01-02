import type { ReactNode } from 'react';

export const ShellFrame = ({
  header,
  side,
  overlays,
  children,
}: {
  readonly header: ReactNode;
  readonly side: ReactNode;
  readonly overlays?: ReactNode;
  readonly children: ReactNode;
}) => (
  <div className="grid min-h-screen grid-cols-[minmax(0,1fr)] grid-rows-[64px_1fr] sm:grid-cols-[183px_minmax(0,1fr)]">
    <div className="min-w-0 sm:col-span-2">{header}</div>
    {side}
    <main className="min-w-0 p-4 pb-24 sm:p-8 sm:pb-8">{children}</main>
    {overlays}
  </div>
);
