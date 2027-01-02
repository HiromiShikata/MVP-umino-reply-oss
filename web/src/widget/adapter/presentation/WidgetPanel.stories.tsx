import type { Meta, StoryObj } from '@storybook/react-vite';
import type { VisitorWidgetDto } from '../../../../../src/contract/v1/dto';
import type { WidgetMessage } from '../../domain/WidgetMessage';
import { WidgetFrame } from './WidgetFrame';
import { WidgetPanel } from './WidgetPanel';

const widget: VisitorWidgetDto = {
  siteCode: 'sample-site',
  botName: 'Stellar Dune Reply',
  companyName: 'サンプル株式会社',
  firstGreeting: 'ご質問をどうぞ。',
  acceptingState: 'accepting',
};

const HANDOFF_SENTENCE =
  'こちらではお答えできないため、担当者からご連絡します。メールアドレスか電話番号をお聞かせください。';

const meta = {
  title: 'widget/WidgetPanel',
  component: WidgetPanel,
  render: (args) => (
    <WidgetFrame>
      <WidgetPanel {...args} />
    </WidgetFrame>
  ),
  args: {
    widget,
    messages: [],
    answering: false,
    handedOff: false,
    handoffState: 'idle',
    errorMessage: null,
    onAsk: () => undefined,
    onHandoff: () => undefined,
  },
} satisfies Meta<typeof WidgetPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

const question: WidgetMessage = {
  id: 'q1',
  sender: 'visitor',
  body: '毎週プランの料金はいくらですか。',
  citedKnowledgeTitles: [],
};
const answer: WidgetMessage = {
  id: 'a1',
  sender: 'ai',
  body: '毎週プランは月19万円です。',
  citedKnowledgeTitles: ['顧問契約の内容と料金'],
};

export const Empty: Story = {};

export const WithAnswer: Story = { args: { messages: [question, answer] } };

export const Streaming: Story = {
  args: {
    answering: true,
    messages: [question, { id: 'pending-answer', sender: 'ai', body: '毎週プランは月', citedKnowledgeTitles: [] }],
  },
};

export const AfterMonthlyLimit: Story = {
  args: {
    handedOff: true,
    messages: [question, { id: 'a2', sender: 'ai', body: HANDOFF_SENTENCE, citedKnowledgeTitles: [] }],
  },
};

export const Paused: Story = {
  args: { widget: { ...widget, acceptingState: 'paused' } },
};
