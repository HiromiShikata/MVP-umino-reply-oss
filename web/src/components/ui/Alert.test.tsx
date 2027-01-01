import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Alert, AlertDescription } from './Alert';

describe('Alert', () => {
  it('shows an aria-hidden icon with its text', () => {
    const { container } = render(
      <Alert variant="destructive">
        <AlertDescription>通信に失敗しました。</AlertDescription>
      </Alert>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('通信に失敗しました。');
    expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });
});
