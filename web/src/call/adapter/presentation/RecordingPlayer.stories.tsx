import type { Meta, StoryObj } from '@storybook/react-vite';
import { RecordingPlayer } from './RecordingPlayer';

const meta = {
  title: 'Call/RecordingPlayer',
  component: RecordingPlayer,
  args: {
    src: '/api/v1/tenants/tenant-story/calls/inq-story/recording',
    downloadUrl: '/api/v1/tenants/tenant-story/calls/inq-story/recording?download=1',
    captionsUrl: 'data:text/vtt,WEBVTT',
    durationSeconds: 70,
  },
} satisfies Meta<typeof RecordingPlayer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
