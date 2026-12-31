import { useState } from 'react';
import { Send } from '@/shared/presentation/LucideIcons';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';

export const QuestionForm = ({
  disabled,
  onSubmit,
}: {
  readonly disabled: boolean;
  readonly onSubmit: (question: string) => void;
}) => {
  const [text, setText] = useState('');
  return (
    <form
      className="flex gap-2 border-t border-line bg-surface p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() === '' || disabled) {
          return;
        }
        onSubmit(text);
        setText('');
      }}
    >
      <label htmlFor="widget-question" className="sr-only">
        質問を入力
      </label>
      <Input
        id="widget-question"
        value={text}
        maxLength={1000}
        placeholder="質問を入力"
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 flex-1"
      />
      <Button type="submit" size="icon" disabled={disabled || text.trim() === ''} aria-label="送信">
        <Send aria-hidden="true" />
      </Button>
    </form>
  );
};
