import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { BOTTOM_NAVIGATION_PATHS, NAVIGATION_ITEMS } from '../../domain/NavigationItem';
import { BottomNavigation } from './BottomNavigation';
import { Header } from './Header';
import { MenuSheet } from './MenuSheet';
import { SideNavigation } from './SideNavigation';
import { UserMenu } from './UserMenu';

const meta = {
  title: 'shell/Shell',
  decorators: [
    (Story) => (
      <MemoryRouter initialEntries={['/account']}>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const HeaderWithUserMenu: Story = {
  render: () => <Header userMenu={<UserMenu displayName="担当者" onSignOut={() => undefined} />} />,
};
export const HeaderWithPersonName: Story = {
  render: () => <Header userMenu={<UserMenu displayName="山田 花子" onSignOut={() => undefined} />} />,
};
export const Side: Story = { render: () => <SideNavigation items={NAVIGATION_ITEMS} /> };
export const Bottom: Story = {
  render: () => (
    <BottomNavigation
      items={NAVIGATION_ITEMS.filter((item) => BOTTOM_NAVIGATION_PATHS.includes(item.path))}
      onMenu={() => undefined}
    />
  ),
};
export const Menu: Story = { render: () => <MenuSheet items={NAVIGATION_ITEMS} onClose={() => undefined} /> };
