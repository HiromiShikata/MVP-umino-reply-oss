import type { Meta, StoryObj } from '@storybook/react-vite';
import { KnowledgeDocumentForm } from './KnowledgeDocumentForm';

const organizations = [
  { id: 'org-hq', name: '本社', parentOrganizationId: null, userCount: 0 },
  { id: 'org-sales', name: '営業部', parentOrganizationId: 'org-hq', userCount: 0 },
];

const meta = {
  title: 'knowledge-edit/KnowledgeDocumentForm',
  component: KnowledgeDocumentForm,
  args: {
    draft: { title: '', body: '', sourceUrl: '', organizationId: null, answerAudience: { kind: 'everyone' } },
    onDraftChange: () => undefined,
    organizations,
    isNew: true,
    published: false,
    saving: false,
    message: null,
    onSave: () => undefined,
    onPublishedChange: () => undefined,
  },
} satisfies Meta<typeof KnowledgeDocumentForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NewDraft: Story = {};
export const EditingPublished: Story = {
  args: {
    isNew: false,
    published: true,
    draft: {
      title: '営業時間の案内',
      body: '平日の9時から18時まで受け付けます。',
      sourceUrl: 'https://example.test/hours',
      organizationId: 'org-sales',
      answerAudience: { kind: 'everyone' },
    },
    message: { tone: 'success', text: '保存しました。' },
  },
};
export const SaveFailed: Story = { args: { message: { tone: 'error', text: '保存できませんでした。' } } };
