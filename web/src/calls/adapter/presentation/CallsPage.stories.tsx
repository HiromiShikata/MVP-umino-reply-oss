import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { buildCallsListViewModel } from '../../domain/callsViewModel';
import { CallsPage } from './CallsPage';

const meta = {
  title: 'calls/CallsPage',
  component: CallsPage,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof CallsPage>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { view: buildCallsListViewModel([]) } };
export const WithCalls: Story = {
  args: {
    view: buildCallsListViewModel([
      {
        inquiryId: 'inq-1',
        startedAt: '2026-12-28T01:20:00Z',
        endedAt: '2026-12-28T01:22:10Z',
        durationSeconds: 130,
        recordingConsent: true,
        transcriptConsent: true,
        title: '準委任やSESの契約は受けてもらえますか',
        status: 'answered',
        handoffReason: null,
        handoffContactPhone: null,
        hasRecording: true,
        reception: null,
      },
      {
        inquiryId: 'inq-2',
        startedAt: '2026-12-28T12:05:00Z',
        endedAt: '2026-12-28T12:05:40Z',
        durationSeconds: 40,
        recordingConsent: false,
        transcriptConsent: false,
        title: null,
        status: 'handoff',
        handoffReason: 'outside_reception_hours',
        handoffContactPhone: '09012345678',
        hasRecording: false,
        reception: null,
      },
    ]),
  },
};
