import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CallSummary, CallTranscriptSegment } from '../../../src/contract/v1/dto';
import { CallDetailView } from './adapter/presentation/CallDetailView';
import { buildCallDetailViewModel } from './domain/callDetailViewModel';

const TENANT_ID = 'tenant-sample-kobo';
const INQUIRY_ID = 'inq-1';
const RECORDING_URL = `/api/v1/tenants/${TENANT_ID}/calls/${INQUIRY_ID}/recording`;

const call = (overrides: Partial<CallSummary>): CallSummary => ({
  inquiryId: INQUIRY_ID,
  startedAt: '2026-12-28T01:20:00Z',
  endedAt: '2026-12-28T01:21:10Z',
  durationSeconds: 70,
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

const renderDetail = (overrides: Partial<CallSummary>, segments: readonly CallTranscriptSegment[] = []) => {
  const view = buildCallDetailViewModel({ tenantId: TENANT_ID, call: call(overrides), segments });
  return render(
    <MemoryRouter>
      <CallDetailView view={view} />
    </MemoryRouter>,
  );
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('CallDetailView recording player', () => {
  it('shows a play button, a progress track and a time label for a call with a recording', () => {
    const { container } = renderDetail({ hasRecording: true, durationSeconds: 70 });

    expect(screen.getByRole('button', { name: '再生' })).toBeTruthy();
    expect(container.querySelector('[role="progressbar"], [role="slider"], input[type="range"]')).not.toBeNull();
    expect(screen.getByText('0:00 / 1:10')).toBeTruthy();
  });

  it("renders a native audio element whose src is the call's recording URL", () => {
    const { container } = renderDetail({ hasRecording: true });

    const audio = container.querySelector('audio');
    expect(audio).not.toBeNull();
    expect(audio?.getAttribute('src')).toBe(RECORDING_URL);
  });

  it("toggles the audio element's play state when the play button is clicked", () => {
    const played: HTMLMediaElement[] = [];
    const paused: HTMLMediaElement[] = [];
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      played.push(this);
      return Promise.resolve();
    });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
      paused.push(this);
    });
    const { container } = renderDetail({ hasRecording: true });
    const audio = container.querySelector('audio');

    fireEvent.click(screen.getByRole('button', { name: '再生' }));
    expect(played).toEqual([audio]);

    fireEvent.click(screen.getByRole('button', { name: /再生|一時停止/ }));
    expect(paused).toEqual([audio]);
  });

  it('shows no audio element and the no-recording text for a call without a recording', () => {
    const { container } = renderDetail({ hasRecording: false });

    expect(container.querySelector('audio')).toBeNull();
    expect(screen.getByText('録音はありません。')).toBeTruthy();
  });

  it('offers a download link to the recording with download=1 when a recording is present', () => {
    renderDetail({ hasRecording: true });

    const link = screen.getByRole('link', { name: 'ダウンロード' });
    expect(link.getAttribute('href')).toBe(`${RECORDING_URL}?download=1`);
  });
});

describe('CallDetailView header', () => {
  it.each([
    { name: 'answered call', status: 'answered' as const, expected: '回答済み' },
    { name: 'handoff call', status: 'handoff' as const, expected: '引き継ぎ中' },
  ])(
    'shows the $name status label, the hidden-number label and the start time without a duration',
    ({ status, expected }) => {
      renderDetail({ status, startedAt: '2026-12-28T01:20:00Z', durationSeconds: 70 });

      const header = screen.getByText(expected).parentElement;
      expect(header?.textContent).toBe(`${expected}番号非表示12/28 10:20`);
    },
  );
});

describe('CallDetailView handoff details', () => {
  it('keeps the handoff reason label and its reason text in one element group', () => {
    renderDetail({ status: 'handoff', handoffReason: 'outside_reception_hours', handoffContactPhone: null });

    const group = screen.getByText('引き継ぎの理由').parentElement;
    expect(group?.textContent).toBe('引き継ぎの理由営業時間外');
  });

  it.each([
    { name: 'an empty contact', handoffContactPhone: null, expected: '連絡先未入力' },
    { name: 'a captured contact', handoffContactPhone: '09012345678', expected: '連絡先09012345678' },
  ])('keeps the contact label and its value in one element group for $name', ({ handoffContactPhone, expected }) => {
    renderDetail({ status: 'handoff', handoffReason: 'outside_reception_hours', handoffContactPhone });

    const group = screen.getByText('連絡先').parentElement;
    expect(group?.textContent).toBe(expected);
  });
});

describe('CallDetailView transcript', () => {
  it.each([
    { name: 'AI line', speaker: 'ai' as const, text: 'ご用件をお聞かせください。', speakerLabel: 'AI' },
    {
      name: 'visitor line',
      speaker: 'visitor' as const,
      text: 'SESの契約は受けてもらえますか',
      speakerLabel: '番号非表示',
    },
  ])('renders the speaker label inside the message box of the $name', ({ speaker, text, speakerLabel }) => {
    renderDetail({}, [{ startOffsetMs: 0, speaker, text }]);

    const messageBox = screen.getByText(text).parentElement;
    expect(messageBox).not.toBeNull();
    expect(within(messageBox as HTMLElement).getByText(speakerLabel)).toBeTruthy();
  });
});
