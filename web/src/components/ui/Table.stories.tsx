import type { Meta, StoryObj } from '@storybook/react-vite';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './Table';

const meta = { title: 'ui/Table', component: Table } satisfies Meta<typeof Table>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Roles: Story = {
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>ロール</TableHead>
          <TableHead>できること</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Owner</TableCell>
          <TableCell>すべて</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};
