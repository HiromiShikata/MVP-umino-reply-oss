import { NavLink } from 'react-router';
import { Menu } from '@/shared/presentation/LucideIcons';
import type { NavigationItem } from '../../domain/NavigationItem';

const ITEM_CLASS = 'flex h-16 flex-col items-center justify-center gap-0.5 whitespace-nowrap text-[12px] text-muted';
const ACTIVE_CLASS = 'font-bold text-primary shadow-[inset_0_3px_var(--color-primary)]';

export const BottomNavigation = ({
  items,
  onMenu,
  menuActive = false,
}: {
  readonly items: readonly NavigationItem[];
  readonly onMenu: () => void;
  readonly menuActive?: boolean;
}) => (
  <nav
    aria-label="主な機能（スマートフォン）"
    className="pointer-events-auto fixed inset-x-0 bottom-0 z-[60] grid grid-flow-col auto-cols-fr border-t border-line bg-surface sm:hidden"
  >
    {items.map((item) => (
      <NavLink
        key={item.path}
        to={item.path}
        className={({ isActive }) => `${ITEM_CLASS} ${isActive && !menuActive ? ACTIVE_CLASS : ''}`}
      >
        <item.icon aria-hidden="true" className="size-5" />
        {item.label}
      </NavLink>
    ))}
    {items.length > 0 && items.every((item) => item.permission === undefined) ? null : (
      <button type="button" onClick={onMenu} className={`${ITEM_CLASS} ${menuActive ? ACTIVE_CLASS : ''}`}>
        <Menu aria-hidden="true" className="size-5" />
        メニュー
      </button>
    )}
  </nav>
);
