import { readFileSync } from 'node:fs';
import { fireEvent } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';

const scriptText = readFileSync('web/public/embed.js', 'utf8');

const loadEmbed = () => {
  const script = document.createElement('script');
  script.src = 'https://reply.example.test/embed.js';
  script.setAttribute('data-site-code', 'sample-site');
  document.body.append(script);
  Object.defineProperty(document, 'currentScript', { configurable: true, value: script });
  new Function(scriptText)();
  return { frame: document.querySelector('iframe') as HTMLIFrameElement };
};

describe('embed close and reopen', () => {
  it('hides the same iframe, shows a focused reopen button, and restores the iframe', () => {
    const { frame } = loadEmbed();
    expect(document.querySelector('[aria-label="お問い合わせを開く"]')).toBeNull();
    const source = frame.contentWindow;
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://reply.example.test',
        source,
        data: { type: 'sample-kobo-reply:close' },
      }),
    );
    const button = document.querySelector('[aria-label="お問い合わせを開く"]') as HTMLButtonElement;
    expect(frame.style.display).toBe('none');
    expect(button.type).toBe('button');
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(frame.style.display).toBe('');
    expect(document.querySelector('[aria-label="お問い合わせを開く"]')).toBeNull();
    expect(document.activeElement).toBe(frame);
  });

  it('ignores messages from another origin, source, or type', () => {
    const { frame } = loadEmbed();
    const messages = [
      { origin: 'https://other.example.test', source: frame.contentWindow, data: { type: 'sample-kobo-reply:close' } },
      { origin: 'https://reply.example.test', source: window, data: { type: 'sample-kobo-reply:close' } },
      { origin: 'https://reply.example.test', source: frame.contentWindow, data: { type: 'other' } },
    ];
    for (const message of messages) window.dispatchEvent(new MessageEvent('message', message));
    expect(frame.style.display).toBe('');
    expect(document.querySelector('[aria-label="お問い合わせを開く"]')).toBeNull();
  });
});
