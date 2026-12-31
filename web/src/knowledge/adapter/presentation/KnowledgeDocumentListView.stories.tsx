import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import type { KnowledgeDocumentSummary } from '../../../../../src/contract/v1/dto';
import { KnowledgeDocumentListView } from './KnowledgeDocumentListView';

const documents: readonly KnowledgeDocumentSummary[] = [
  {
    id: 'doc-1',
    title: '営業時間の案内',
    body: '平日の9時から18時まで受け付けます。',
    sourceUrl: 'https://example.test/hours',
    status: 'published',
    organizationId: null,
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
  {
    id: 'doc-2',
    title: '駐車場の案内',
    body: '建物の裏に来客用の駐車場があります。',
    sourceUrl: null,
    status: 'draft',
    organizationId: null,
    updatedAt: '2026-12-20T09:00:00.000Z',
  },
];

const tabs = [
  { filter: 'all', label: 'すべて', count: 2 },
  { filter: 'published', label: '公開中', count: 1 },
  { filter: 'draft', label: '下書き', count: 1 },
] as const;

const meta = {
  title: 'knowledge/KnowledgeDocumentListView',
  component: KnowledgeDocumentListView,
  decorators: [
    (Story) => (
      <MemoryRouter initialEntries={['/knowledge']}>
        <Story />
      </MemoryRouter>
    ),
  ],
  args: {
    tabs,
    activeFilter: 'all',
    documents,
    totalCount: 2,
    query: '',
    onQueryChange: () => undefined,
    filterHref: () => '?',
    loading: false,
    onFilesSelected: () => undefined,
  },
} satisfies Meta<typeof KnowledgeDocumentListView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {};
export const Loading: Story = {
  args: { documents: [], totalCount: 0, loading: true, tabs: tabs.map((tab) => ({ ...tab, count: null })) },
};
export const NoMatch: Story = { args: { documents: [], query: '見つからない語', activeFilter: 'draft' } };
export const NoRecords: Story = {
  args: { documents: [], totalCount: 0, tabs: tabs.map((tab) => ({ ...tab, count: 0 })) },
};
