import type { Meta, StoryObj } from '@storybook/react-vite';
import { PhoneSettingsForm } from './PhoneSettingsForm';

const meta = {
  title: 'settings-phone/PhoneSettingsForm',
  component: PhoneSettingsForm,
  args: {
    draft: {
      phoneNumbers: [],
      receptionStartTime: '09:00',
      receptionEndTime: '22:00',
      greetingText: 'お電話ありがとうございます。株式会社星砂ラボです。',
      outOfHoursGuidance: '受付時間外です。',
      handoffDestination: null,
      organizationId: null,
      receptionMode: 'answer_registered',
      recordingMode: 'ask_consent',
      receptionFeatureState: 'unreleased',
    },
    onDraftChange: () => undefined,
    saving: false,
    message: null,
    onSave: () => undefined,
    organizations: [],
  },
} satisfies Meta<typeof PhoneSettingsForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoNumber: Story = {};
export const NumberSet: Story = {
  args: {
    draft: {
      phoneNumbers: ['050-XXXX-XXXX'],
      receptionStartTime: '09:00',
      receptionEndTime: '22:00',
      greetingText: 'お電話ありがとうございます。株式会社星砂ラボです。',
      outOfHoursGuidance: '受付時間外です。',
      handoffDestination: null,
      organizationId: null,
      receptionMode: 'answer_registered',
      recordingMode: 'ask_consent',
      receptionFeatureState: 'unreleased',
    },
  },
};
export const ReceptionReleased: Story = {
  args: {
    draft: {
      phoneNumbers: ['050-XXXX-XXXX'],
      receptionStartTime: '09:00',
      receptionEndTime: '22:00',
      greetingText: 'お電話ありがとうございます。株式会社星砂ラボです。',
      outOfHoursGuidance: '受付時間外です。',
      handoffDestination: null,
      organizationId: null,
      receptionMode: 'listen_only',
      recordingMode: 'announce_recording',
      receptionFeatureState: 'released',
    },
  },
};
export const Saved: Story = { args: { message: { tone: 'success', text: '保存しました。' } } };
