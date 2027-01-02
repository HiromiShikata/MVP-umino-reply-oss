import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { COMPANY_SYMBOL_SRC } from '@/shared/companyBranding';
import { Header } from './Header';

describe('Header', () => {
  it('shows the company symbol configured for a white background', () => {
    const { container } = render(<Header userMenu={null} />);
    const symbol = container.querySelector('img');
    expect(symbol?.getAttribute('src')).toBe(COMPANY_SYMBOL_SRC);
  });
});
