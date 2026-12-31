import { NavLink } from 'react-router';
import { Sheet, SheetContent, SheetTitle } from '../../../components/ui/Sheet';
import type { NavigationItem } from '../../domain/NavigationItem';

export const MenuSheet = ({
  items,
  onClose,
}: {
  readonly items: readonly NavigationItem[];
  readonly onClose: () => void;
}) => (
  <Sheet open onOpenChange={(open) => (open ? undefined : onClose())}>
    <SheetContent
      side="bottom"
      overlayClassName="inset-x-0 top-0 bottom-16 bg-[rgba(20,24,32,0.45)]"
      aria-describedby={undefined}
      className="bottom-16 gap-0 rounded-t-[14px] border-0 px-4 pt-2 pb-1 sm:hidden [&>button]:hidden"
    >
      <SheetTitle className="sr-only">メニュー</SheetTitle>
      {items.map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          onClick={onClose}
          className="flex min-h-[60px] items-center gap-4 whitespace-nowrap border-b border-line text-text last:border-b-0 aria-[current=page]:font-bold aria-[current=page]:text-primary"
        >
          <item.icon aria-hidden="true" className="size-5" />
          {item.label}
        </NavLink>
      ))}
    </SheetContent>
  </Sheet>
);
