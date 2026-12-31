import { describe, expect, it } from 'vitest';
import {
  countKnowledgeTabs,
  filterKnowledgeDocuments,
  type KnowledgeStatusFilter,
  parseKnowledgeStatusFilter,
} from './KnowledgeStatusFilter';

const documents = [
  { id: 'a', title: 'Opening hours', body: 'Weekdays only', status: 'published' },
  { id: 'b', title: 'Parking', body: 'Behind the building', status: 'draft' },
  { id: 'c', title: 'Refund policy', body: 'Within 30 days', status: 'published' },
] as const;

describe('countKnowledgeTabs', () => {
  it.each([
    { name: 'loaded documents count per tab', input: documents, expected: [3, 2, 1] },
    { name: 'no documents count zero', input: [], expected: [0, 0, 0] },
    { name: 'loading leaves every count unknown', input: null, expected: [null, null, null] },
  ])('$name', ({ input, expected }) => {
    expect(countKnowledgeTabs(input).map((tab) => tab.count)).toEqual(expected);
  });

  it('keeps the tab order all, published, draft', () => {
    expect(countKnowledgeTabs(null).map((tab) => tab.filter)).toEqual(['all', 'published', 'draft']);
  });
});

describe('filterKnowledgeDocuments', () => {
  it.each<{ name: string; filter: KnowledgeStatusFilter; query: string; expected: readonly string[] }>([
    { name: 'all with no query keeps every document', filter: 'all', query: '', expected: ['a', 'b', 'c'] },
    { name: 'a status tab keeps only that status', filter: 'draft', query: '', expected: ['b'] },
    { name: 'query matches the title ignoring case', filter: 'all', query: '  PARKING ', expected: ['b'] },
    { name: 'query matches the body', filter: 'all', query: '30 days', expected: ['c'] },
    { name: 'query and tab combine', filter: 'published', query: 'policy', expected: ['c'] },
    { name: 'a query with no match returns nothing', filter: 'all', query: 'zzz', expected: [] },
  ])('$name', ({ filter, query, expected }) => {
    expect(filterKnowledgeDocuments(documents, filter, query).map((document) => document.id)).toEqual(expected);
  });
});

describe('parseKnowledgeStatusFilter', () => {
  it.each([
    { value: null, expected: 'all' },
    { value: 'published', expected: 'published' },
    { value: 'draft', expected: 'draft' },
    { value: 'archived', expected: 'all' },
  ])('reads $value as $expected', ({ value, expected }) => {
    expect(parseKnowledgeStatusFilter(value)).toBe(expected);
  });
});
