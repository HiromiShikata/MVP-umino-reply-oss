import '@testing-library/jest-dom/vitest';

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { WebSettingsDto } from '../../../../../src/contract/v1/dto';
import { WebSettingsForm } from './WebSettingsForm';

const draft: WebSettingsDto = {
  siteCode: 'sample-kobo',
  allowedOrigins: [],
  acceptingState: 'accepting',
  organizationId: null,
};

describe('Web settings embed code', () => {
  it('executes the served embed script with this site code', async () => {
    render(
      <WebSettingsForm
        draft={draft}
        onDraftChange={vi.fn()}
        addError={null}
        onAddOrigin={vi.fn()}
        saving={false}
        message={null}
        onSave={vi.fn()}
      />,
    );

    const code = screen
      .getByRole('heading', { name: 'サイトに貼るコード' })
      .parentElement?.querySelector('pre')?.textContent;
    expect(code).toBeDefined();
    const script = document.createElement('script');
    script.setAttribute('data-site-code', draft.siteCode);
    const source = code?.match(/src="([^"]+)"/)?.[1];
    expect(source).toBe(`${window.location.origin}/embed.js`);

    const sourceText = readFileSync(resolve(process.cwd(), 'web/public/embed.js'), 'utf8');
    script.src = source as string;
    vi.spyOn(document, 'currentScript', 'get').mockReturnValue(script);
    new Function(sourceText)();

    const widget = document.querySelector('iframe');
    expect(widget).not.toBeNull();
    expect(widget).toHaveAttribute(
      'src',
      `${window.location.origin}/w/${draft.siteCode}?parent=${encodeURIComponent(window.location.origin)}`,
    );
  });
});
