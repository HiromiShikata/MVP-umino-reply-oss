import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Label } from '../../../components/ui/Label';
import type { WidgetContact, WidgetHandoffState } from '../../domain/WidgetMessage';

const EMPTY_CONTACT: WidgetContact = { name: '', contact: '' };

export const HandoffForm = ({
  state,
  onSubmit,
}: {
  readonly state: WidgetHandoffState;
  readonly onSubmit: (contact: WidgetContact) => void;
}) => {
  const [contact, setContact] = useState<WidgetContact>(EMPTY_CONTACT);
  if (state === 'sent') {
    return (
      <p role="status" className="rounded-lg bg-soft p-3 text-sm text-on-soft">
        連絡先を受け付けました。担当者からご連絡します。
      </p>
    );
  }
  const hasContact = contact.contact.trim() !== '';
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (hasContact && state !== 'sending') {
          onSubmit(contact);
        }
      }}
    >
      <Label className="flex flex-col gap-1">
        <span>お名前（任意）</span>
        <Input
          autoComplete="name"
          value={contact.name}
          maxLength={60}
          onChange={(event) => setContact({ ...contact, name: event.target.value })}
        />
      </Label>
      <Label className="flex flex-col gap-1">
        <span>メールアドレスか電話番号</span>
        <Input
          autoComplete="email"
          value={contact.contact}
          onChange={(event) => setContact({ ...contact, contact: event.target.value })}
        />
      </Label>
      {hasContact ? null : <p className="text-sm text-muted">メールアドレスか電話番号を入力してください</p>}
      <Button type="submit" disabled={!hasContact || state === 'sending'}>
        送信
      </Button>
    </form>
  );
};
