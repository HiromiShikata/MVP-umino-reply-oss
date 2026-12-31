import { describe, expect, it } from 'vitest';
import type {
  VisitorAnswerDeltaEvent,
  VisitorAnswerFinishedEvent,
  VisitorInquiryStartedEvent,
  VisitorMessageView,
} from './dto';
import { API_V1_ENDPOINTS } from './endpoints';

describe('visitor streaming contract', () => {
  it('defines the visitor streaming responses', () => {
    expect(API_V1_ENDPOINTS.find(({ id }) => id === 'visitor.inquiry.create')?.response).toBe(
      'text/event-stream (VisitorInquiryStartedEvent, VisitorAnswerDeltaEvent, VisitorAnswerFinishedEvent)',
    );
    expect(API_V1_ENDPOINTS.find(({ id }) => id === 'visitor.message.create')?.response).toBe(
      'text/event-stream (VisitorAnswerDeltaEvent, VisitorAnswerFinishedEvent)',
    );
  });

  it('exports the visitor streaming event shapes', () => {
    const started: VisitorInquiryStartedEvent = { inquiryId: 'inquiry-1', visitorToken: 'token-1' };
    const delta: VisitorAnswerDeltaEvent = { text: 'answer' };
    const view: VisitorMessageView = {
      id: 'message-1',
      sender: 'ai',
      body: 'answer',
      createdAt: '2026-01-01T00:00:00.000Z',
      citedKnowledgeTitles: ['Guide'],
    };
    const finished: VisitorAnswerFinishedEvent = { message: view, handedOff: false };

    expect(started).toEqual({ inquiryId: 'inquiry-1', visitorToken: 'token-1' });
    expect(delta).toEqual({ text: 'answer' });
    expect(finished.message.sender).toBe('ai');
  });
});
