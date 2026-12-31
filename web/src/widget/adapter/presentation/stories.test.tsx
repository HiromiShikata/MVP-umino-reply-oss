import { render } from '@testing-library/react';
import type * as React from 'react';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

type Args = Record<string, unknown>;
interface StoryMeta {
  readonly component: React.FunctionComponent<Args>;
  readonly render?: (args: Args) => unknown;
  readonly args?: Args;
}

const modules = import.meta.glob('./*.stories.tsx', { eager: true }) as Record<string, Record<string, unknown>>;

const cases = Object.entries(modules).flatMap(([file, module]) => {
  const meta = module.default as StoryMeta;
  return Object.entries(module)
    .filter(([name]) => name !== 'default')
    .map(([name, value]) => ({ label: `${file} ${name}`, meta, story: value as { args?: Args } }));
});

describe('widget stories', () => {
  it('covers every widget component with stories', () => {
    expect(cases.length).toBeGreaterThanOrEqual(17);
  });

  it.each(cases.map((testCase) => [testCase.label, testCase] as const))('renders %s', (_label, { meta, story }) => {
    const args = { ...meta.args, ...story.args };
    const element = meta.render ? meta.render(args) : createElement(meta.component, args);
    const { container } = render(element as React.ReactElement);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });
});
