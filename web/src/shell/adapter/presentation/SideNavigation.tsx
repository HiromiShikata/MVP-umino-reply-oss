import { NavLink } from 'react-router';
import { BOTTOM_NAVIGATION_PATHS, type NavigationItem } from '../../domain/NavigationItem';

export const SideNavigation = ({ items }: { readonly items: readonly NavigationItem[] }) => (
  <nav aria-label="主な機能" className="hidden w-[183px] shrink-0 flex-col gap-1 bg-sidebar px-3 py-5 sm:flex">
    {items.map((item) => (
      <NavLink
        key={item.path}
        to={item.path}
        aria-label={item.label}
        data-label={item.label}
        className="flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sidebar-text aria-[current=page]:bg-primary aria-[current=page]:font-bold aria-[current=page]:text-on-primary"
      >
        <item.icon aria-hidden="true" className="size-5 shrink-0" />
        {BOTTOM_NAVIGATION_PATHS.includes(item.path) ? (
          <span data-label={item.label} className="after:content-[attr(data-label)]" />
        ) : (
          item.label
        )}
      </NavLink>
    ))}
  </nav>
);
