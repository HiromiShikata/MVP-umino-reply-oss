import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UsersImportPage } from './index';

afterEach(() => vi.restoreAllMocks());
describe('users import', () => {
  it('renders the import page', () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: { tenantId: 't' } }))));
    render(
      <MemoryRouter>
        <UsersImportPage />
      </MemoryRouter>,
    );
    expect(screen.getByText('利用者のアップロード')).toBeTruthy();
  });
});
