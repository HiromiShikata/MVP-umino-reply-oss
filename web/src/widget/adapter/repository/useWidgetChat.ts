import { useEffect, useState } from 'react';
import type {
  VisitorAnswerDeltaEvent,
  VisitorAnswerFinishedEvent,
  VisitorInquiryReadResponse,
  VisitorInquiryStartedEvent,
  VisitorMessageView,
  VisitorWidgetDto,
} from '../../../../../src/contract/v1/dto';
import type { WidgetContact, WidgetHandoffState, WidgetMessage } from '../../domain/WidgetMessage';
import { type VisitorApiResult, visitorFetchJson, visitorStream } from './visitorApi';

export type WidgetLoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly widget: VisitorWidgetDto }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'failed'; readonly message: string };

interface InquirySession {
  readonly inquiryId: string;
  readonly visitorToken: string;
}

const STAFF_POLL_INTERVAL_MS = 5000;
const PENDING_ANSWER_ID = 'pending-answer';
const CONNECTION_FAILED_MESSAGE = '通信に失敗しました。もう一度お試しください。';
const ANSWER_FAILED_MESSAGE = '回答を作れませんでした。担当者からご連絡します。連絡先をお聞かせください。';

const toWidgetMessage = (view: VisitorMessageView): WidgetMessage => ({
  id: view.id,
  sender: view.sender,
  body: view.body,
  citedKnowledgeTitles: view.citedKnowledgeTitles,
});

const trimOrNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

export const useWidgetChat = (siteCode: string, parentOrigin: string) => {
  const [load, setLoad] = useState<WidgetLoadState>({ kind: 'loading' });
  const [session, setSession] = useState<InquirySession | null>(null);
  const [messages, setMessages] = useState<readonly WidgetMessage[]>([]);
  const [answering, setAnswering] = useState(false);
  const [handedOff, setHandedOff] = useState(false);
  const [handoffState, setHandoffState] = useState<WidgetHandoffState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    visitorFetchJson<VisitorWidgetDto>('GET', `/visitor/widgets/${encodeURIComponent(siteCode)}`, parentOrigin)
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (result.ok) {
          setLoad({ kind: 'loaded', widget: result.data });
        } else if (result.status === 404) {
          setLoad({ kind: 'not-found' });
        } else {
          setLoad({ kind: 'failed', message: result.message });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoad({ kind: 'failed', message: CONNECTION_FAILED_MESSAGE });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [siteCode, parentOrigin]);

  useEffect(() => {
    if (session === null || answering) {
      return;
    }
    const refresh = (): void => {
      visitorFetchJson<VisitorInquiryReadResponse>(
        'GET',
        `/visitor/inquiries/${encodeURIComponent(session.inquiryId)}`,
        parentOrigin,
        { visitorToken: session.visitorToken },
      )
        .then((result) => {
          if (result.ok) {
            setMessages(result.data.messages.map(toWidgetMessage));
            setHandedOff(
              result.data.status === 'handoff' || result.data.messages.some((message) => message.sender === 'staff'),
            );
          }
        })
        .catch(() => undefined);
    };
    const timer = setInterval(refresh, STAFF_POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [session, answering, parentOrigin]);

  const handleStreamEvent = (
    event: { readonly event: string; readonly data: string },
    pending: { session: InquirySession | null },
  ): void => {
    if (event.event === 'inquiry') {
      const started = JSON.parse(event.data) as VisitorInquiryStartedEvent;
      pending.session = { inquiryId: started.inquiryId, visitorToken: started.visitorToken };
      setSession(pending.session);
    } else if (event.event === 'answer-delta') {
      const delta = JSON.parse(event.data) as VisitorAnswerDeltaEvent;
      setMessages((current) =>
        current.map((message) =>
          message.id === PENDING_ANSWER_ID ? { ...message, body: `${message.body}${delta.text}` } : message,
        ),
      );
    } else if (event.event === 'answer-finished') {
      const finished = JSON.parse(event.data) as VisitorAnswerFinishedEvent;
      setMessages((current) =>
        current.map((message) => (message.id === PENDING_ANSWER_ID ? toWidgetMessage(finished.message) : message)),
      );
      if (finished.handedOff) {
        setHandedOff(true);
      }
    } else if (event.event === 'error') {
      setMessages((current) => current.filter((message) => message.id !== PENDING_ANSWER_ID));
      setErrorMessage(ANSWER_FAILED_MESSAGE);
      setHandedOff(true);
    }
  };

  const ask = async (question: string): Promise<void> => {
    const trimmed = question.trim();
    if (trimmed === '' || answering) {
      return;
    }
    setErrorMessage(null);
    setAnswering(true);
    setMessages((current) => [
      ...current,
      { id: `visitor-${current.length}`, sender: 'visitor', body: trimmed, citedKnowledgeTitles: [] },
      { id: PENDING_ANSWER_ID, sender: 'ai', body: '', citedKnowledgeTitles: [] },
    ]);
    const pending: { session: InquirySession | null } = { session };
    try {
      const path =
        session === null
          ? `/visitor/widgets/${encodeURIComponent(siteCode)}/inquiries`
          : `/visitor/inquiries/${encodeURIComponent(session.inquiryId)}/messages`;
      const body = session === null ? { question: trimmed } : { visitorToken: session.visitorToken, question: trimmed };
      await visitorStream(path, parentOrigin, body, (event) => handleStreamEvent(event, pending));
    } catch (error) {
      setMessages((current) => current.filter((message) => message.id !== PENDING_ANSWER_ID));
      setErrorMessage(error instanceof Error ? error.message : CONNECTION_FAILED_MESSAGE);
    } finally {
      setAnswering(false);
      setSession(pending.session);
    }
  };

  const requestHandoff = async (contact: WidgetContact): Promise<void> => {
    if (session === null) {
      return;
    }
    setHandoffState('sending');
    let result: VisitorApiResult<void>;
    try {
      result = await visitorFetchJson<void>(
        'POST',
        `/visitor/inquiries/${encodeURIComponent(session.inquiryId)}/handoff`,
        parentOrigin,
        {
          body: {
            visitorToken: session.visitorToken,
            contactName: trimOrNull(contact.name),
            contact: trimOrNull(contact.contact),
          },
        },
      );
    } catch {
      setHandoffState('failed');
      setErrorMessage(CONNECTION_FAILED_MESSAGE);
      return;
    }
    if (result.ok) {
      setHandoffState('sent');
      setErrorMessage(null);
    } else {
      setHandoffState('failed');
      setErrorMessage(result.message);
    }
  };

  return { load, messages, answering, handedOff, handoffState, errorMessage, ask, requestHandoff };
};
