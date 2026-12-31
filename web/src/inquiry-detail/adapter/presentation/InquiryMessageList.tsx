import { Fragment } from 'react';
import { Flag, Globe, Sparkles, User } from '@/shared/presentation/LucideIcons';
import type { InquiryMessageDto } from '../../../../../src/contract/v1/dto';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { formatInquiryMessageDate, formatInquiryMessageTime } from '../../../inquiries/domain/InquiryDisplay';

type Props = {
  readonly messages: readonly InquiryMessageDto[];
  readonly onReportError: (messageId: string) => void;
};

export const InquiryMessageList = ({ messages, onReportError }: Props) => (
  <>
    {messages.map((message, index) => {
      const date = formatInquiryMessageDate(message.createdAt);
      const previous = messages[index - 1];
      return (
        <Fragment key={message.id}>
          {previous && formatInquiryMessageDate(previous.createdAt) === date ? null : (
            <h2 className="self-center text-[15px] text-muted">{date}</h2>
          )}
          <article
            className={`flex max-w-[88%] flex-col gap-2.5 rounded-xl border p-3.5 ${
              message.sender === 'ai' ? 'self-end border-soft bg-soft' : 'self-start border-line bg-surface'
            }`}
          >
            <p className="flex items-center gap-1.5 text-[15px] text-muted">
              {message.sender === 'visitor' ? (
                <Globe aria-hidden="true" className="size-4" />
              ) : message.sender === 'ai' ? (
                <Sparkles aria-hidden="true" className="size-4" />
              ) : (
                <User aria-hidden="true" className="size-4" />
              )}
              {message.sender === 'visitor' ? '訪問者' : message.sender === 'ai' ? 'AI' : '担当者'}
              {` · ${formatInquiryMessageTime(message.createdAt)}`}
            </p>
            <p className="whitespace-pre-wrap break-words">{message.body}</p>
            {message.sender === 'ai' && message.citedKnowledgeDocuments.length > 0 ? (
              <div className="flex flex-col gap-1 text-[15px] text-muted">
                {message.citedKnowledgeDocuments.map((doc) => (
                  <p className="flex flex-wrap items-center gap-2" key={doc.id}>
                    {doc.title}
                    <Badge className="gap-1">{doc.status === 'draft' ? '下書き' : '公開'}</Badge>
                  </p>
                ))}
              </div>
            ) : null}
            {message.sender === 'ai' ? (
              <Button
                variant="outline"
                className="min-h-11 self-start bg-surface px-4 text-base font-bold shadow-none"
                onClick={() => onReportError(message.id)}
              >
                <Flag aria-hidden="true" className="size-4" />
                誤り
              </Button>
            ) : null}
          </article>
        </Fragment>
      );
    })}
  </>
);
