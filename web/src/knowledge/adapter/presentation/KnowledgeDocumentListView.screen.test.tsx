import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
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

type ViewProps = Parameters<typeof KnowledgeDocumentListView>[0];

const baseProps = {
  tabs,
  activeFilter: 'all',
  documents,
  totalCount: 2,
  query: '',
  onQueryChange: () => undefined,
  filterHref: (filter: string) => (filter === 'all' ? '?' : `?status=${filter}`),
  loading: false,
} as unknown as ViewProps;

const renderView = (props: Partial<ViewProps> = {}) =>
  render(
    <MemoryRouter initialEntries={['/knowledge']}>
      <KnowledgeDocumentListView {...baseProps} {...props} />
    </MemoryRouter>,
  );

const luminanceOf = (color: string): number | null => {
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
  if (!match) return null;
  const [r, g, b] = match.slice(1, 4).map((channel) => Number(channel) / 255);
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};

describe('KnowledgeDocumentListView screen', () => {
  describe('header', () => {
    it('shows the page title 回答情報', () => {
      renderView();

      expect(screen.getByRole('heading', { level: 1, name: '回答情報' })).toBeInTheDocument();
    });

    it('shows アップロード and 追加 side by side, in that order', () => {
      renderView();

      const upload = screen.getByRole('button', { name: 'アップロード' });
      const add = screen.getByRole('link', { name: '追加' });

      expect(add).toHaveAttribute('href', '/knowledge/new');
      expect(upload.parentElement).toBe(add.parentElement);
      expect(upload.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('gives the アップロード control a file input that accepts only .txt and .md, with multiple selection', () => {
      const { container } = renderView();

      const input = container.querySelector('input[type="file"]');
      expect(input).not.toBeNull();
      const accept = input?.getAttribute('accept') ?? '';
      expect(accept).toContain('.txt');
      expect(accept).toContain('.md');
      expect(accept).not.toContain('.pdf');
      expect(input).toHaveAttribute('multiple');
    });
  });

  describe('status tabs', () => {
    it('shows すべて, 公開中, 下書き in that order, each with its count', () => {
      renderView();

      const tabLinks = screen.getAllByRole('link', { name: /^(すべて|公開中|下書き)/ });
      expect(tabLinks.map((link) => link.textContent?.replace(/\s+/g, ''))).toEqual(['すべて2', '公開中1', '下書き1']);
    });

    it('marks the active tab with aria-current and leaves the others unmarked', () => {
      renderView({ activeFilter: 'all' });

      expect(screen.getByRole('link', { name: /^すべて/ })).toHaveAttribute('aria-current');
      expect(screen.getByRole('link', { name: /^公開中/ })).not.toHaveAttribute('aria-current');
      expect(screen.getByRole('link', { name: /^下書き/ })).not.toHaveAttribute('aria-current');
    });

    it('marks 下書き as the active tab when the draft filter is active', () => {
      renderView({ activeFilter: 'draft', documents: [documents[1]!], totalCount: 2 });

      expect(screen.getByRole('link', { name: /^下書き/ })).toHaveAttribute('aria-current');
      expect(screen.getByRole('link', { name: /^すべて/ })).not.toHaveAttribute('aria-current');
    });
  });

  describe('search', () => {
    it('shows a search input with the placeholder 題名・本文を検索', () => {
      renderView();

      expect(screen.getByPlaceholderText('題名・本文を検索')).toBeInTheDocument();
    });

    it('reports typed text through onQueryChange', () => {
      const onQueryChange = vi.fn();
      renderView({ onQueryChange });

      fireEvent.change(screen.getByPlaceholderText('題名・本文を検索'), { target: { value: '駐車場' } });

      expect(onQueryChange).toHaveBeenCalledWith('駐車場');
    });
  });

  describe('document cards', () => {
    it('shows no table and one list item per document', () => {
      renderView();

      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    it('shows the title, the source hostname, the update date and the status of each document', () => {
      renderView();

      const [publishedCard, draftCard] = screen.getAllByRole('listitem');
      expect(publishedCard).toBeDefined();
      expect(draftCard).toBeDefined();

      const published = within(publishedCard!);
      expect(published.getByText('Opening hours')).toBeInTheDocument();
      expect(published.getByText('example.test')).toBeInTheDocument();
      expect(published.queryByText(/https?:\/\//)).toBeNull();
      expect(published.getByText('更新 12/01')).toBeInTheDocument();
      expect(published.getByText('公開中')).toBeInTheDocument();

      const draft = within(draftCard!);
      expect(draft.getByText('Parking')).toBeInTheDocument();
      expect(draft.getByText('出典なし')).toBeInTheDocument();
      expect(draft.getByText('更新 12/20')).toBeInTheDocument();
      expect(draft.getByText('下書き')).toBeInTheDocument();
    });

    it('shows a check icon in the 公開中 status chip', () => {
      renderView();

      const [publishedCard] = screen.getAllByRole('listitem');
      const chip = within(publishedCard!).getByText('公開中');
      const icon = chip.closest('span')?.querySelector('svg') ?? chip.querySelector('svg');
      expect(icon).not.toBeNull();
      expect(icon?.getAttribute('class') ?? '').toMatch(/lucide-check\b/);
    });

    it('shows a file icon in the 下書き status chip', () => {
      renderView();

      const [, draftCard] = screen.getAllByRole('listitem');
      const chip = within(draftCard!).getByText('下書き');
      const icon = chip.closest('span')?.querySelector('svg') ?? chip.querySelector('svg');
      expect(icon).not.toBeNull();
      expect(icon?.getAttribute('class') ?? '').toMatch(/lucide-file/);
    });

    it.each(['公開中', '下書き'])('gives the %s status chip a light, not dark, background', (label) => {
      renderView();

      const [publishedCard, draftCard] = screen.getAllByRole('listitem');
      const card = label === '公開中' ? publishedCard : draftCard;
      expect(card).toBeDefined();
      if (!card) throw new Error(`missing ${label} card`);
      const chip = within(card).getByText(label);
      const background = window.getComputedStyle(chip).backgroundColor;
      const luminance = luminanceOf(background);

      expect(luminance, `computed background was "${background}"`).not.toBeNull();
      expect(luminance as number).toBeGreaterThan(0.5);
    });
  });

  describe('empty states', () => {
    it('shows 回答情報はまだありません。 when there are no documents and no search', () => {
      renderView({
        documents: [],
        totalCount: 0,
        query: '',
        tabs: tabs.map((tab) => ({ ...tab, count: 0 })),
      });

      expect(screen.getByText('回答情報はまだありません。')).toBeInTheDocument();
    });

    it('shows 該当する回答情報はありません when a search matches nothing', () => {
      renderView({ documents: [], totalCount: 2, query: '見つからない語' });

      expect(screen.getByText('該当する回答情報はありません')).toBeInTheDocument();
      expect(screen.queryByText('回答情報はまだありません。')).toBeNull();
    });
  });
});
