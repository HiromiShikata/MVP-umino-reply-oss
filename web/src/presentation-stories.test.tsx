import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

const modules = import.meta.glob('./**/adapter/presentation/*.stories.tsx', { eager: true }) as Record<
  string,
  Record<string, unknown>
>;

interface StoryModule {
  readonly default: { readonly component?: (props: Record<string, unknown>) => ReactElement; readonly args?: object };
}

const cases = Object.entries(modules).flatMap(([file, module]) => {
  const meta = (module as unknown as StoryModule).default;
  return Object.entries(module)
    .filter(([name]) => name !== 'default')
    .map(([name, value]) => ({
      file,
      name,
      Component: meta.component as ((props: Record<string, unknown>) => ReactElement) | undefined,
      Render: (value as { render?: (args: Record<string, unknown>) => ReactElement }).render,
      args: { ...meta.args, ...((value as { args?: object }).args ?? {}) } as Record<string, unknown>,
    }));
});

describe('presentation stories', () => {
  it('finds the screen stories', () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  it.each(cases)('renders $file $name without an API', ({ Component, Render, args }) => {
    const element = Render ? Render(args) : Component ? <Component {...args} /> : null;
    expect(element).toBeTruthy();
    render(<MemoryRouter>{element}</MemoryRouter>);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
});
