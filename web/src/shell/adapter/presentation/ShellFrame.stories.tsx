import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { PageHeader } from '../../../components/ui/PageHeader';
import { NAVIGATION_ITEMS } from '../../domain/NavigationItem';
import { Header } from './Header';
import { ShellFrame } from './ShellFrame';
import { SideNavigation } from './SideNavigation';
import { UserMenu } from './UserMenu';

const longDisplayName = 'LongDisplayNameWithoutSpacesForTheOverflowCheck0123456789ABCDEFGHIJKLMNOP Operations Manager';
const longPageTitle = 'Inquiry list page title that is long enough to check the header and the main column together';

const assertNoHorizontalOverflow = async () => {
  await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
  const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  document.body.dataset.horizontalOverflow = String(overflow);
  if (overflow > 0) throw new Error(`content is ${overflow}px wider than the screen`);
};

const meta = {
  title: 'shell/ShellFrame',
  component: ShellFrame,
  decorators: [
    (Story) => (
      <MemoryRouter initialEntries={['/inquiries']}>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof ShellFrame>;
export default meta;
type Story = StoryObj<typeof meta>;

export const LongDisplayNameAndTitle: Story = {
  args: {
    header: <Header userMenu={<UserMenu displayName={longDisplayName} onSignOut={() => undefined} />} />,
    side: <SideNavigation items={NAVIGATION_ITEMS} />,
    children: <PageHeader title={longPageTitle} />,
  },
  play: assertNoHorizontalOverflow,
};
