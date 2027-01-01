import { useState } from 'react';
import { Send } from '@/shared/presentation/LucideIcons';
import { Button } from '../../../components/ui/Button';

export const InquiryReplyForm = ({ onSend }: { readonly onSend: (body: string) => Promise<boolean> }) => {
  const [body, setBody] = useState('');
  const handleSend = async () => {
    const trimmed = body.trim();
    if (!trimmed) return;
    if (await onSend(trimmed)) setBody('');
  };
  return (
    <div className="flex flex-col items-end gap-3">
      <textarea
        aria-label="返信"
        placeholder="返信"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        className="min-h-24 w-full resize-none rounded-lg border border-line bg-surface p-3.5 text-base focus-visible:outline-2 focus-visible:outline-primary"
      />
      <Button className="min-h-11 px-5 text-base font-bold" onClick={() => void handleSend()}>
        <Send aria-hidden="true" className="size-4" />
        送信
      </Button>
    </div>
  );
};
