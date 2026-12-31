import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { VisitorWidgetDto } from '../../../../../src/contract/v1/dto';
import { WidgetPanel, type WidgetPanelProps } from './WidgetPanel';

const widget: VisitorWidgetDto = {
  siteCode: 'sample-site',
  botName: 'Stellar Dune Reply',
  companyName: '株式会社星砂ラボ',
  firstGreeting: 'ご質問をどうぞ。',
  acceptingState: 'accepting',
};

const props = (onClose?: () => void): WidgetPanelProps => ({
  widget,
  messages: [],
  answering: false,
  handedOff: false,
  handoffState: 'idle',
  errorMessage: null,
  onAsk: () => undefined,
  onHandoff: () => undefined,
  onClose,
});

describe('widget close control', () => {
  it('calls onClose from the close button and Escape', () => {
    const onClose = vi.fn();
    render(<WidgetPanel {...props(onClose)} />);
    const button = screen.getByRole('button', { name: '閉じる' });
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('does not render a close button without onClose', () => {
    render(<WidgetPanel {...props()} />);
    expect(screen.queryByRole('button', { name: '閉じる' })).toBeNull();
  });
});
