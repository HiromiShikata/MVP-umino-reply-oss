import { describe, expect, it } from 'vitest';
import { formatOverflowReport, type OverflowSnapshot } from './overflow-report';

const base: OverflowSnapshot = {
  url: 'http://127.0.0.1:8787/inquiries?status=all&page=1',
  openDialogs: [],
  scrollWidth: 412,
  clientWidth: 390,
  offenders: [],
};

describe('formatOverflowReport', () => {
  it('names the page state and the widths', () => {
    const report = formatOverflowReport(base);
    expect(report).toContain('scrollWidth=412px clientWidth=390px');
    expect(report).toContain('url=http://127.0.0.1:8787/inquiries?status=all&page=1');
    expect(report).toContain('openDialogs=none');
    expect(report).toContain('none found');
  });

  it('lists the open dialogs by name', () => {
    const report = formatOverflowReport({ ...base, openDialogs: ['メニュー'] });
    expect(report).toContain('openDialogs="メニュー"');
  });

  it('gives tag, role, class, text, and both edges of each offender', () => {
    const report = formatOverflowReport({
      ...base,
      offenders: [
        {
          tag: 'SPAN',
          role: 'img',
          className: 'whitespace-nowrap text-muted',
          text: 'Web の訪問者 · 1/2 12:34',
          left: 20.4,
          right: 431.6,
        },
      ],
    });
    expect(report).toContain(
      '<SPAN role=img class="whitespace-nowrap text-muted"> text="Web の訪問者 · 1/2 12:34" left=20px right=432px',
    );
  });

  it('cuts text at 40 characters by code point, not by byte or UTF-16 unit', () => {
    const text = 'あ'.repeat(45);
    const report = formatOverflowReport({
      ...base,
      offenders: [{ tag: 'P', role: null, className: '', text, left: 0, right: 500 }],
    });
    expect(report).toContain(`text="${'あ'.repeat(40)}..."`);
    expect(report).not.toContain('あ'.repeat(41));
  });
});
