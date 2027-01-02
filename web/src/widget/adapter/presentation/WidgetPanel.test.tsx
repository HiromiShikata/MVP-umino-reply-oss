import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { COMPANY_SYMBOL_REVERSE_SRC } from '@/shared/companyBranding';
import type { VisitorWidgetDto } from '../../../../../src/contract/v1/dto';
import type { WidgetMessage } from '../../domain/WidgetMessage';
import { WidgetPanel, type WidgetPanelProps } from './WidgetPanel';

const widget: VisitorWidgetDto = {
  siteCode: 'sample-site',
  botName: 'Stellar Dune Reply',
  companyName: 'サンプル株式会社',
  firstGreeting: 'ご質問をどうぞ。',
  acceptingState: 'accepting',
};

const HANDOFF_SENTENCE = '担当者からご連絡します。メールアドレスか電話番号をお聞かせください。';

const question: WidgetMessage = {
  id: 'q1',
  sender: 'visitor',
  body: '毎週プランの料金はいくらですか。',
  citedKnowledgeTitles: [],
};

const props = (overrides: Partial<WidgetPanelProps> = {}): WidgetPanelProps => ({
  widget,
  messages: [],
  answering: false,
  handedOff: false,
  handoffState: 'idle',
  errorMessage: null,
  onAsk: () => undefined,
  onHandoff: () => undefined,
  ...overrides,
});

describe('widget conversation', () => {
  it('scrolls the conversation to the newest message when it arrives', () => {
    const { rerender } = render(<WidgetPanel {...props({ messages: [question] })} />);
    const log = screen.getByRole('log');
    let scrollTop = 0;
    Object.defineProperty(log, 'scrollHeight', { configurable: true, value: 900 });
    Object.defineProperty(log, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value;
      },
    });
    rerender(
      <WidgetPanel
        {...props({
          messages: [
            question,
            { id: 'a1', sender: 'ai', body: '毎週プランは月19万円です。', citedKnowledgeTitles: [] },
          ],
        })}
      />,
    );
    expect(log.scrollTop).toBe(900);
  });

  it('shows a streamed answer as it grows, with its cited knowledge titles', () => {
    const { rerender } = render(
      <WidgetPanel
        {...props({
          answering: true,
          messages: [question, { id: 'pending-answer', sender: 'ai', body: '毎週プランは', citedKnowledgeTitles: [] }],
        })}
      />,
    );
    expect(screen.getByText('毎週プランは')).toBeTruthy();
    rerender(
      <WidgetPanel
        {...props({
          answering: false,
          messages: [
            question,
            {
              id: 'a1',
              sender: 'ai',
              body: '毎週プランは月19万円です。',
              citedKnowledgeTitles: ['顧問契約の内容と料金'],
            },
          ],
        })}
      />,
    );
    expect(screen.getByText('毎週プランは月19万円です。')).toBeTruthy();
    const sources = screen.getByRole('list', { name: '根拠' });
    expect(within(sources).getByText('顧問契約の内容と料金')).toBeTruthy();
  });

  it('shows the one contact input only after a handoff', () => {
    const { rerender } = render(<WidgetPanel {...props()} />);
    expect(screen.queryByLabelText('メールアドレスか電話番号')).toBeNull();
    rerender(<WidgetPanel {...props({ handedOff: true })} />);
    expect(screen.getByLabelText('メールアドレスか電話番号')).toBeTruthy();
  });

  it('keeps the contact entry inside the conversation region after a handoff', () => {
    render(<WidgetPanel {...props({ handedOff: true })} />);

    const log = screen.getByRole('log');
    expect(within(log).getByLabelText('メールアドレスか電話番号')).toBeTruthy();
    expect(within(log).getByRole('button', { name: '送信' })).toBeTruthy();
  });

  it('places one contact entry in the handoff message box even when the sentence repeats', () => {
    render(
      <WidgetPanel
        {...props({
          handedOff: true,
          messages: [
            question,
            { id: 'a2', sender: 'ai', body: HANDOFF_SENTENCE, citedKnowledgeTitles: [] },
            { id: 'a3', sender: 'ai', body: `続きです。${HANDOFF_SENTENCE}`, citedKnowledgeTitles: [] },
          ],
        })}
      />,
    );

    const messageBox = screen.getByText(HANDOFF_SENTENCE).closest('[data-message-box]');
    expect(messageBox).not.toBeNull();
    expect(within(messageBox as HTMLElement).getByLabelText('メールアドレスか電話番号')).toBeTruthy();
    expect(within(messageBox as HTMLElement).getByRole('button', { name: '送信' })).toBeTruthy();
    expect(screen.getAllByLabelText('メールアドレスか電話番号')).toHaveLength(1);
  });

  it('shows the contact entry in the conversation when no message contains the handoff sentence', () => {
    render(
      <WidgetPanel
        {...props({
          handedOff: true,
          messages: [question, { id: 'a4', sender: 'ai', body: '担当者におつなぎします。', citedKnowledgeTitles: [] }],
        })}
      />,
    );

    const log = screen.getByRole('log');
    expect(within(log).getByLabelText('メールアドレスか電話番号')).toBeTruthy();
    expect(within(log).getByRole('button', { name: '送信' })).toBeTruthy();
  });

  it('keeps the accepted contact closing message inside the conversation region', () => {
    render(<WidgetPanel {...props({ handoffState: 'sent', handedOff: true })} />);

    expect(within(screen.getByRole('log')).getByText('連絡先を受け付けました。担当者からご連絡します。')).toBeTruthy();
  });

  it('keeps cited knowledge titles in the answer message box', () => {
    const answer = '毎週プランは月19万円です。';
    render(
      <WidgetPanel
        {...props({
          messages: [
            question,
            { id: 'a5', sender: 'ai', body: answer, citedKnowledgeTitles: ['顧問契約の内容と料金'] },
          ],
        })}
      />,
    );

    const messageBox = screen.getByText(answer).closest('[data-message-box]');
    expect(messageBox).not.toBeNull();
    expect(within(messageBox as HTMLElement).getByRole('list', { name: '根拠' })).toBeTruthy();
    expect(within(messageBox as HTMLElement).getByText('顧問契約の内容と料金')).toBeTruthy();
  });

  it('keeps the question box open after the monthly limit, with the handoff sentence and the contact form', () => {
    render(
      <WidgetPanel
        {...props({
          handedOff: true,
          messages: [question, { id: 'a2', sender: 'ai', body: HANDOFF_SENTENCE, citedKnowledgeTitles: [] }],
        })}
      />,
    );
    expect(screen.getByText(HANDOFF_SENTENCE)).toBeTruthy();
    expect(screen.getByLabelText('メールアドレスか電話番号')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: '質問を入力' }) as HTMLInputElement).disabled).toBe(false);
    expect(screen.queryByText('現在はお問い合わせを受け付けていません。')).toBeNull();
  });

  it('shows the company symbol configured for a coloured background in the panel header', () => {
    const { container } = render(<WidgetPanel {...props()} />);
    const symbol = container.querySelector('header img');
    expect(symbol?.getAttribute('src')).toBe(COMPANY_SYMBOL_REVERSE_SRC);
  });
});
