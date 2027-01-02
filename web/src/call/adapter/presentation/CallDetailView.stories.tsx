import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { buildCallDetailViewModel } from '../../domain/callDetailViewModel';
import { CallDetailView } from './CallDetailView';

const call = {
  inquiryId: 'inq-1',
  startedAt: '2026-12-28T01:20:00Z',
  endedAt: '2026-12-28T01:22:10Z',
  durationSeconds: 130,
  recordingConsent: true,
  transcriptConsent: true,
  title: '準委任やSESの契約は受けてもらえますか',
  status: 'answered' as const,
  handoffReason: null,
  handoffContactPhone: null,
  hasRecording: true,
  reception: null,
};

const meta = {
  title: 'call/CallDetailView',
  component: CallDetailView,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof CallDetailView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithRecordingAndTranscript: Story = {
  args: {
    view: buildCallDetailViewModel({
      tenantId: 'tenant-sample-kobo',
      call,
      segments: [
        { startOffsetMs: 0, speaker: 'ai', text: 'ご用件をお聞かせください。' },
        { startOffsetMs: 4000, speaker: 'visitor', text: '準委任やSESの契約は受けてもらえますか' },
      ],
    }),
  },
};
export const Handoff: Story = {
  args: {
    view: buildCallDetailViewModel({
      tenantId: 'tenant-sample-kobo',
      call: {
        ...call,
        status: 'handoff',
        handoffReason: 'outside_reception_hours',
        handoffContactPhone: '09012345678',
        hasRecording: false,
        reception: null,
        recordingConsent: false,
        transcriptConsent: false,
        title: null,
      },
      segments: [],
    }),
  },
};
