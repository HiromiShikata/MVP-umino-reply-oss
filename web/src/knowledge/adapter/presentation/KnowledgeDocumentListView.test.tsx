import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { KnowledgeDocumentSummary } from '../../../../../src/contract/v1/dto';
import { KnowledgeDocumentListView } from './KnowledgeDocumentListView';

const documents: readonly KnowledgeDocumentSummary[] = [
  {
    id: 'doc-1',
    title: 'Opening hours',
    body: 'Weekdays only',
    sourceUrl: 'https://example.test/hours',
    status: 'published',
    organizationId: null,
    updatedAt: '2026-12-01T09:00:00.000Z',
  },
  {
    id: 'doc-2',
    title: 'Parking',
    body: 'Behind the building',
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

const renderView = (props: Partial<Parameters<typeof KnowledgeDocumentListView>[0]>) =>
  render(
    <MemoryRouter>
      <KnowledgeDocumentListView
        tabs={tabs}
        activeFilter="all"
        documents={documents}
        totalCount={2}
        query=""
        onQueryChange={() => undefined}
        filterHref={() => '?'}
        loading={false}
        onFilesSelected={() => undefined}
        {...props}
      />
    </MemoryRouter>,
  );

describe('KnowledgeDocumentListView', () => {
  it('lists each document as a card with its title, source, updated date and status', () => {
    const { container } = renderView({});
    expect(container.querySelector('table')).toBeNull();
    const cards = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    const opening = cards[0] as HTMLElement;
    expect(within(opening).getByText('Opening hours').closest('a')?.getAttribute('href')).toBe('/knowledge/doc-1');
    expect(within(opening).getByText('example.test')).toBeTruthy();
    expect(within(opening).getByText('更新 12/01')).toBeTruthy();
    expect(within(opening).getByText('公開中')).toBeTruthy();
    const parking = cards[1] as HTMLElement;
    expect(within(parking).getByText('出典なし')).toBeTruthy();
    expect(within(parking).getByText('下書き')).toBeTruthy();
  });

  it('shows the loading state, no table and no empty title while the list loads', () => {
    const { container } = renderView({ documents: [], loading: true, totalCount: 0 });
    expect(screen.getByRole('status')).toHaveTextContent('読み込み中');
    expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('回答情報はまだありません。')).toBeNull();
  });

  it('shows no tab count while the list loads', () => {
    renderView({
      documents: [],
      loading: true,
      totalCount: 0,
      tabs: tabs.map((tab) => ({ ...tab, count: null })),
    });
    const nav = screen.getByRole('navigation', { name: '状態' });
    expect(within(nav).queryAllByText(/^\d+$/)).toHaveLength(0);
  });

  it('shows the no-match title when a query filters out every document', () => {
    renderView({ documents: [], query: 'zzz', totalCount: 2 });
    expect(screen.getByText('該当する回答情報はありません')).toBeTruthy();
    expect(screen.queryByText('回答情報はまだありません。')).toBeNull();
  });

  it('shows the empty title when no document exists at all', () => {
    renderView({ documents: [], totalCount: 0, tabs: tabs.map((tab) => ({ ...tab, count: 0 })) });
    expect(screen.getByText('回答情報はまだありません。')).toBeTruthy();
    expect(screen.queryByText('該当する回答情報はありません')).toBeNull();
  });
});
