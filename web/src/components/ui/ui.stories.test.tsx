import { render } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

const stories = import.meta.glob('./*.stories.tsx', { eager: true }) as Record<string, Record<string, unknown>>;

describe('portable UI stories', () => {
  const cases = Object.entries(stories).flatMap(([file, module]) => {
    const meta = module.default as { component?: (props: Record<string, unknown>) => unknown };
    return Object.entries(module)
      .filter(([name]) => name !== 'default')
      .map(([name, value]) => ({
        file,
        name,
        story: value as { args?: Record<string, unknown>; render?: () => unknown },
        component: meta.component,
      }));
  });

  it.each(cases)('renders $file $name', ({ story, component }) => {
    const element = story.render
      ? story.render()
      : createElement(component as React.ComponentType<Record<string, unknown>>, story.args ?? {});
    expect(element).toBeTruthy();
    render(element as React.ReactElement);
  });
});
