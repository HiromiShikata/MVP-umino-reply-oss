import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import type { CallSummary } from '../../../src/contract/v1/dto';
import { CallsPage } from './adapter/presentation/CallsPage';
import { buildCallsListViewModel } from './domain/callsViewModel';

const call = (overrides: Partial<CallSummary>): CallSummary => ({
  inquiryId: 'inq-1',
  startedAt: '2026-12-28T01:20:00Z',
  endedAt: '2026-12-28T01:22:10Z',
  durationSeconds: 130,
  recordingConsent: true,
  transcriptConsent: true,
  title: 'SESの契約について',
  status: 'answered',
  handoffReason: null,
  handoffContactPhone: null,
  hasRecording: true,
  reception: null,
  ...overrides,
});

const twoCalls: CallSummary[] = [
  call({ inquiryId: 'inq-1', durationSeconds: 130, status: 'answered' }),
  call({
    inquiryId: 'inq-2',
    startedAt: '2026-12-28T03:00:00Z',
    durationSeconds: 70,
    status: 'handoff',
    handoffReason: 'outside_reception_hours',
    title: '打ち合わせの日程について',
  }),
];

const renderList = (calls: CallSummary[]) =>
  render(
    <MemoryRouter>
      <CallsPage view={buildCallsListViewModel(calls)} />
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
});

describe('CallsPage list', () => {
  it('shows the call count followed by the total duration without a 通話 prefix', () => {
    renderList(twoCalls);

    const countLine = screen.getByText(/2件/);
    expect(countLine.textContent).toMatch(/^2件\s*·\s*合計 3分20秒$/);
    expect(screen.queryByText(/通話\s*2件/)).toBeNull();
  });

  it('links each row to its call detail page', () => {
    const { container } = renderList(twoCalls);

    const hrefs = Array.from(container.querySelectorAll('a')).map((anchor) => anchor.getAttribute('href'));
    expect(hrefs).toEqual(['/calls/inq-1', '/calls/inq-2']);
  });

  it('renders the status label in the same element group as the date and duration line', () => {
    renderList(twoCalls.slice(0, 1));

    const dateLine = screen.getByText('12/28 10:20 · 2分10秒');
    const status = screen.getByText('回答済み');
    expect(status.parentElement).not.toBeNull();
    expect(status.parentElement).toBe(dateLine.parentElement);
  });

  it('shows the row start time in JST without a year and the count with a sub-minute total', () => {
    renderList([call({ startedAt: '2026-12-28T11:55:00Z', durationSeconds: 45 })]);

    expect(screen.getByText('12/28 20:55 · 45秒')).toBeTruthy();
    expect(screen.getByText('1件 · 合計 45秒')).toBeTruthy();
  });
});
