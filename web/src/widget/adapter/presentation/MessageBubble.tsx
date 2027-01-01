import type { ReactNode } from 'react';
import { BookOpen } from '@/shared/presentation/LucideIcons';
import type { WidgetMessage } from '../../domain/WidgetMessage';

export const MessageBubble = ({
  message,
  children,
}: {
  readonly message: WidgetMessage;
  readonly children?: ReactNode;
}) => {
  const fromVisitor = message.sender === 'visitor';
  const wide = children !== undefined && children !== null;
  return (
    <div className={`flex flex-col gap-1.5 ${fromVisitor ? 'items-end' : 'items-start'}`}>
      {message.sender === 'staff' ? <span className="text-xs text-muted">担当者</span> : null}
      <div
        data-message-box=""
        className={`flex flex-col items-start gap-1.5 rounded-lg px-3 py-2 ${wide ? 'w-full' : 'max-w-[85%]'} ${
          fromVisitor ? 'bg-soft text-on-soft' : 'border border-line bg-surface text-text'
        }`}
      >
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{message.body === '' ? '…' : message.body}</p>
        {message.citedKnowledgeTitles.length > 0 ? (
          <ul aria-label="根拠" className="flex flex-wrap gap-1.5">
            {message.citedKnowledgeTitles.map((title) => (
              <li
                key={title}
                className="flex items-center gap-1.5 rounded bg-soft px-2 py-1 text-xs font-bold text-on-soft"
              >
                <BookOpen aria-hidden="true" className="size-3.5 shrink-0" />
                {title}
              </li>
            ))}
          </ul>
        ) : null}
        {wide ? <div className="w-full">{children}</div> : null}
      </div>
    </div>
  );
};
