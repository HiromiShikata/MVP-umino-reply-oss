import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./App', () => ({ App: () => <p>application</p> }));

afterEach(() => {
  vi.resetModules();
  document.body.innerHTML = '';
});

describe('web entry point', () => {
  it('mounts the application at the root element', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    vi.resetModules();
    await import('./main');
    await waitFor(() => expect(screen.getByText('application')).toBeTruthy());
  });

  it('fails when the root element is missing', async () => {
    vi.resetModules();
    await expect(import('./main')).rejects.toThrow('The root element is missing from index.html.');
  });
});
