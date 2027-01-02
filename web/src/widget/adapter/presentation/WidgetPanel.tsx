import { useEffect, useRef } from 'react';
import { COMPANY_SYMBOL_REVERSE_SRC } from '@/shared/companyBranding';
import { X } from '@/shared/presentation/LucideIcons';
import type { VisitorWidgetDto } from '../../../../../src/contract/v1/dto';
import {
  HANDOFF_SENTENCE,
  type WidgetContact,
  type WidgetHandoffState,
  type WidgetMessage,
} from '../../domain/WidgetMessage';
import { HandoffForm } from './HandoffForm';
import { MessageBubble } from './MessageBubble';
import { QuestionForm } from './QuestionForm';

export interface WidgetPanelProps {
  readonly widget: VisitorWidgetDto;
  readonly messages: readonly WidgetMessage[];
  readonly answering: boolean;
  readonly handedOff: boolean;
  readonly handoffState: WidgetHandoffState;
  readonly errorMessage: string | null;
  readonly onAsk: (question: string) => void;
  readonly onHandoff: (contact: WidgetContact) => void;
  readonly onClose?: (() => void) | undefined;
}

export const WidgetPanel = ({
  widget,
  messages,
  answering,
  handedOff,
  handoffState,
  errorMessage,
  onAsk,
  onHandoff,
  onClose,
}: WidgetPanelProps) => {
  useEffect(() => {
    if (onClose === undefined) {
      return;
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.isComposing) {
        onClose();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  const paused = widget.acceptingState === 'paused';
  const conversationRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const conversation = conversationRef.current;
    if (conversation !== null) {
      conversation.scrollTop = conversation.scrollHeight;
    }
  }, [messages, answering, handedOff, handoffState, errorMessage]);
  const entry = handedOff ? <HandoffForm state={handoffState} onSubmit={onHandoff} /> : null;
  const entryMessageId = messages.find(
    (message) => message.sender === 'ai' && message.body.includes(HANDOFF_SENTENCE),
  )?.id;
  return (
    <>
      <header className="flex items-center gap-3 bg-primary px-4 py-3 text-on-primary">
        <img src={COMPANY_SYMBOL_REVERSE_SRC} alt="" className="size-8 shrink-0" />
        <span className="truncate text-base font-bold">{widget.companyName}</span>
        {onClose === undefined ? null : (
          <button
            type="button"
            aria-label="閉じる"
            onClick={onClose}
            className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-on-primary/15 focus-visible:outline-2 focus-visible:outline-on-primary"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        )}
      </header>
      <div
        ref={conversationRef}
        role="log"
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto bg-page px-3 py-3.5"
      >
        <MessageBubble
          message={{ id: 'greeting', sender: 'ai', body: widget.firstGreeting, citedKnowledgeTitles: [] }}
        />
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message}>
            {message.id === entryMessageId ? entry : null}
          </MessageBubble>
        ))}
        {entry !== null && entryMessageId === undefined ? (
          <div data-message-box="" className="rounded-lg border border-line bg-surface px-3 py-2">
            {entry}
          </div>
        ) : null}
      </div>
      {errorMessage === null ? null : (
        <p role="alert" className="mx-3 mb-2 rounded-lg bg-danger-bg p-3 text-sm text-danger-fg">
          {errorMessage}
        </p>
      )}
      {paused ? (
        <p className="border-t border-line bg-page p-3 text-sm text-muted">現在はお問い合わせを受け付けていません。</p>
      ) : (
        <QuestionForm disabled={answering} onSubmit={onAsk} />
      )}
    </>
  );
};
