import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NotYetPage } from '.';

describe('not-yet page', () => {
  it('communicates that the screen is being prepared', () => {
    render(<NotYetPage />);
    expect(screen.getByRole('heading', { name: '準備中' })).toBeTruthy();
    expect(screen.getByText('この画面は次の工程で作ります。')).toBeTruthy();
  });
});
