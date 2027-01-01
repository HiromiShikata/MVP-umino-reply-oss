import { describe, expect, it } from 'vitest';
import { compositeColor, contrastRatio, findContrastViolations } from '../acceptance/contrast';

describe('acceptance contrast calculations', () => {
  it('uses WCAG relative luminance and alpha compositing', () => {
    expect(
      contrastRatio({ red: 0, green: 0, blue: 0, alpha: 1 }, { red: 255, green: 255, blue: 255, alpha: 1 }),
    ).toBeCloseTo(21, 5);
    expect(
      compositeColor({ red: 0, green: 0, blue: 0, alpha: 0.5 }, { red: 255, green: 255, blue: 255, alpha: 1 }),
    ).toEqual({ red: 127.5, green: 127.5, blue: 127.5, alpha: 1 });
  });

  it('keeps amber text on an amber background above the threshold', () => {
    expect(
      contrastRatio({ red: 146, green: 64, blue: 14, alpha: 1 }, { red: 255, green: 251, blue: 235, alpha: 1 }),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('returns only actual contrast violations from browser samples', () => {
    expect(
      findContrastViolations([
        {
          element: 'p.good',
          color: { red: 146, green: 64, blue: 14, alpha: 1 },
          backgrounds: [{ red: 255, green: 251, blue: 235, alpha: 1 }],
        },
        {
          element: 'p.bad',
          color: { red: 255, green: 255, blue: 255, alpha: 1 },
          backgrounds: [{ red: 255, green: 255, blue: 255, alpha: 1 }],
        },
      ]),
    ).toEqual([{ element: 'p.bad', ratio: 1 }]);
  });
});
