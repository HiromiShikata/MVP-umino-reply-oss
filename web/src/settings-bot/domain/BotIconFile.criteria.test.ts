import { describe, expect, it } from 'vitest';
import { ACCEPTED_BOT_ICON_TYPES, BOT_ICON_MAX_BYTES, botIconProblem } from './BotIconFile';

describe('botIconProblem criteria', () => {
  it.each([
    ['image/png', 'PNG'],
    ['image/jpeg', 'JPEG'],
    ['image/webp', 'WebP'],
  ])('accepts %s icons at the 140 KB limit', (type) => {
    expect(ACCEPTED_BOT_ICON_TYPES).toContain(type);
    expect(botIconProblem({ type, size: BOT_ICON_MAX_BYTES })).toBeNull();
  });

  it.each([
    ['image/gif', 'GIF'],
    ['image/svg+xml', 'SVG'],
    ['application/pdf', 'PDF'],
  ])('refuses %s icons with a reason', (type) => {
    const problem = botIconProblem({ type, size: 1 });

    expect(problem).toEqual(expect.any(String));
    expect(problem).not.toBe('');
  });

  it('refuses an accepted image above 140 KB with a reason', () => {
    const problem = botIconProblem({ type: 'image/png', size: BOT_ICON_MAX_BYTES + 1 });

    expect(problem).toEqual(expect.any(String));
    expect(problem).not.toBe('');
  });
});
