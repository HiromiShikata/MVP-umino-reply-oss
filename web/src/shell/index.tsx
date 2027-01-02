import { useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { Building2 } from '../shared/presentation/LucideIcons';
import { ScreenState } from '../shared/presentation/ScreenState';
import { TenantScreenForbidden } from '../shared/presentation/TenantScreenForbidden';
import { BottomNavigation } from './adapter/presentation/BottomNavigation';
import { Header } from './adapter/presentation/Header';
import { MenuSheet } from './adapter/presentation/MenuSheet';
import { SideNavigation } from './adapter/presentation/SideNavigation';
import { UserMenu } from './adapter/presentation/UserMenu';
import { signOutRequest, useCurrentSession } from './adapter/repository/useCurrentSession';
import { BOTTOM_NAVIGATION_PATHS, isTenantScreenPath, NAVIGATION_ITEMS } from './domain/NavigationItem';

export const AppShell = ({
  tenantAdministrationEnabled = true,
  restrictSuperAdminTenantScreens = true,
  phoneReceptionReleased = false,
}: {
  readonly tenantAdministrationEnabled?: boolean;
  readonly restrictSuperAdminTenantScreens?: boolean;
  readonly phoneReceptionReleased?: boolean;
}) => {
  const session = useCurrentSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  if (session.kind === 'loading') {
    return <ScreenState kind="loading" />;
  }
  if (session.kind === 'signedOut') {
    return <Navigate to="/login" replace />;
  }
  const signOut = async () => {
    await signOutRequest();
    navigate('/login', { replace: true });
  };
  const isOperator = restrictSuperAdminTenantScreens && session.user.roleKind === 'superAdmin';
  const navigationItems = phoneReceptionReleased
    ? [
        ...NAVIGATION_ITEMS.slice(0, 3),
        { path: '/caller-companies', label: '会社と業種', icon: Building2, permission: 'KnowledgeManagement' as const },
        ...NAVIGATION_ITEMS.slice(3),
      ]
    : NAVIGATION_ITEMS;
  const allowedItems = navigationItems.filter((item) =>
    item.path === '/admin/tenants'
      ? tenantAdministrationEnabled && session.user.roleKind === 'superAdmin'
      : item.permission !== undefined && session.user.permissions.includes(item.permission),
  );
  const isBottomItem = (item: (typeof allowedItems)[number]) =>
    item.permission === undefined || BOTTOM_NAVIGATION_PATHS.includes(item.path);
  const bottomItems = allowedItems.filter(isBottomItem);
  const menuItems = allowedItems.filter((item) => !isBottomItem(item));
  const menuActive = menuOpen || menuItems.some((item) => pathname.startsWith(item.path));
  return (
    <div className="grid min-h-screen grid-rows-[64px_1fr] sm:grid-cols-[183px_1fr]">
      <div className="sm:col-span-2">
        <Header userMenu={<UserMenu displayName={session.user.displayName} onSignOut={signOut} />} />
      </div>
      <SideNavigation items={allowedItems} />
      <main className="min-w-0 p-4 pb-24 sm:p-8 sm:pb-8">
        {isOperator && isTenantScreenPath(pathname) ? <TenantScreenForbidden title="テナント画面" /> : <Outlet />}
      </main>
      <BottomNavigation items={bottomItems} onMenu={() => setMenuOpen((open) => !open)} menuActive={menuActive} />
      {menuOpen ? <MenuSheet items={menuItems} onClose={() => setMenuOpen(false)} /> : null}
    </div>
  );
};
