import type { ReactNode } from 'react';
import { PRODUCT_NAME } from '@/shared/productName';

export const Header = ({ userMenu }: { readonly userMenu: ReactNode }) => (
  <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-line bg-surface px-4 sm:px-6">
    <p className="flex items-center gap-2 whitespace-nowrap text-lg font-bold text-text">
      <img src="/symbol.svg" alt="" className="size-8" />
      {PRODUCT_NAME}
    </p>
    {userMenu}
  </header>
);
