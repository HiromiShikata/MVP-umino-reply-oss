import { describe, expect, it } from 'vitest';
import {
  formatInquiryListSearch,
  INQUIRY_LIST_PAGE_SIZE,
  inquiryListOffset,
  parseInquiryListSearch,
} from './InquiryListSearch';

describe('inquiry list search', () => {
  it.each([
    ['', { status: 'all', channel: 'all', assignee: 'all', query: '', page: 1 }],
    ['?status=todo', { status: 'todo', channel: 'all', assignee: 'all', query: '', page: 1 }],
    ['status=x', { status: 'all', channel: 'all', assignee: 'all', query: '', page: 1 }],
    ['channel=phone', { status: 'all', channel: 'phone', assignee: 'all', query: '', page: 1 }],
    ['assignee=none', { status: 'all', channel: 'all', assignee: 'none', query: '', page: 1 }],
    ['assignee=user-staff', { status: 'all', channel: 'all', assignee: 'user-staff', query: '', page: 1 }],
    ['q=%20%20', { status: 'all', channel: 'all', assignee: 'all', query: '', page: 1 }],
    ['q=%E6%96%99%E9%87%91', { status: 'all', channel: 'all', assignee: 'all', query: '料金', page: 1 }],
    ['page=3', { status: 'all', channel: 'all', assignee: 'all', query: '', page: 3 }],
    ['page=0', { status: 'all', channel: 'all', assignee: 'all', query: '', page: 1 }],
    ['page=abc', { status: 'all', channel: 'all', assignee: 'all', query: '', page: 1 }],
    ['page=-1', { status: 'all', channel: 'all', assignee: 'all', query: '', page: 1 }],
  ] as const)('parses %s', (search, expected) => expect(parseInquiryListSearch(search)).toEqual(expected));
  it('formats without defaults and round-trips parsed states', () => {
    const states = [
      parseInquiryListSearch(''),
      parseInquiryListSearch('?status=todo&channel=phone&assignee=user-staff&q=%E6%96%99%E9%87%91&page=3'),
    ];
    const firstState = states[0];
    expect(firstState).toBeDefined();
    if (firstState === undefined) throw new Error('Expected a parsed state');
    expect(formatInquiryListSearch(firstState)).toBe('');
    for (const state of states) expect(parseInquiryListSearch(formatInquiryListSearch(state))).toEqual(state);
  });
  it.each([
    [1, 0],
    [2, 20],
    [3, 40],
  ])('calculates offset for page %s', (page, expected) => {
    expect(INQUIRY_LIST_PAGE_SIZE).toBe(20);
    expect(inquiryListOffset(page)).toBe(expected);
  });
});
