import type { Meta, StoryObj } from '@storybook/react-vite';
import { ImportView } from './ImportView';

const base = {
  fileName: '',
  checking: false,
  failedMessage: null,
  rows: null,
  validCount: 0,
  invalidCount: 0,
  appliedCount: null,
  applying: false,
  history: [],
  templateHref: 'data:text/csv;charset=utf-8,name%2Cemail%2Crole%2Corganizations%0A',
  backHref: '/users',
  onFile: () => undefined,
  onApply: () => undefined,
};

const meta = {
  title: 'users-import/ImportView',
  component: ImportView,
  args: base,
} satisfies Meta<typeof ImportView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Checked: Story = {
  args: {
    fileName: 'users.csv',
    rows: [
      {
        lineNumber: 2,
        result: 'registered',
        email: 'registered@example.com',
        displayName: '登録済み利用者',
        roleName: '担当者',
        organizationNames: ['営業部'],
        errors: [],
      },
      {
        lineNumber: 3,
        result: 'invalid',
        email: '',
        displayName: '',
        roleName: '',
        organizationNames: [],
        errors: ['メールアドレスなし'],
      },
    ],
    validCount: 0,
    invalidCount: 1,
    history: [
      {
        importId: 'h1',
        kind: 'users',
        status: 'validated',
        rowCount: 2,
        errorCount: 1,
        createdAt: '2026-12-29T07:00:00.000Z',
      },
    ],
  },
};
export const Applied: Story = { args: { fileName: 'users.csv', appliedCount: 1 } };
