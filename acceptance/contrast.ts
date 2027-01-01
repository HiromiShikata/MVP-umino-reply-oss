export type RgbColor = { readonly red: number; readonly green: number; readonly blue: number; readonly alpha: number };

type TextSample = {
  readonly element: string;
  readonly color: RgbColor;
  readonly backgrounds: readonly RgbColor[];
};

export const compositeColor = (foreground: RgbColor, background: RgbColor): RgbColor => {
  const alpha = foreground.alpha + background.alpha * (1 - foreground.alpha);
  if (alpha === 0) return { red: 0, green: 0, blue: 0, alpha: 0 };
  return {
    red: (foreground.red * foreground.alpha + background.red * background.alpha * (1 - foreground.alpha)) / alpha,
    green: (foreground.green * foreground.alpha + background.green * background.alpha * (1 - foreground.alpha)) / alpha,
    blue: (foreground.blue * foreground.alpha + background.blue * background.alpha * (1 - foreground.alpha)) / alpha,
    alpha,
  };
};

const relativeLuminanceChannel = (channel: number): number => {
  const normalized = channel / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
};

export const contrastRatio = (first: RgbColor, second: RgbColor): number => {
  const luminance = (color: RgbColor) =>
    0.2126 * relativeLuminanceChannel(color.red) +
    0.7152 * relativeLuminanceChannel(color.green) +
    0.0722 * relativeLuminanceChannel(color.blue);
  const firstLuminance = luminance(first);
  const secondLuminance = luminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
};

export const findContrastViolations = (samples: readonly TextSample[]): Array<{ element: string; ratio: number }> =>
  samples.flatMap(({ element, color, backgrounds }) => {
    const background = backgrounds.reduce((current, layer) => compositeColor(layer, current), {
      red: 255,
      green: 255,
      blue: 255,
      alpha: 1,
    });
    const ratio = contrastRatio(compositeColor(color, { red: 255, green: 255, blue: 255, alpha: 1 }), background);
    return ratio < 4.5 ? [{ element, ratio }] : [];
  });

export const visibleTextContrast = async (page: { evaluate: <T>(pageFunction: () => T) => Promise<T> }) => {
  const samples = await page.evaluate(() => {
    const browser = globalThis as unknown as {
      document: {
        createElement: (tagName: string) => {
          getContext: (context: string) => {
            fillStyle: string;
            clearRect: (x: number, y: number, width: number, height: number) => void;
            fillRect: (x: number, y: number, width: number, height: number) => void;
            getImageData: (x: number, y: number, width: number, height: number) => { data: ArrayLike<number> };
          } | null;
        };
        querySelectorAll: (selector: string) => readonly {
          childNodes: readonly { nodeType: number; textContent: string | null }[];
          tagName: string;
          id: string;
          className: string;
          parentElement: unknown;
          getBoundingClientRect: () => { width: number; height: number };
          matches: (selector: string) => boolean;
          closest: (selector: string) => unknown;
        }[];
      };
      getComputedStyle: (element: unknown) => {
        color: string;
        backgroundColor: string;
        visibility: string;
        display: string;
      };
    };
    const canvas = browser.document.createElement('canvas').getContext('2d');
    if (!canvas) throw new Error('canvas is unavailable');
    const readColor = (value: string): RgbColor => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = value;
      canvas.fillRect(0, 0, 1, 1);
      const data = canvas.getImageData(0, 0, 1, 1).data;
      return { red: data[0] ?? 0, green: data[1] ?? 0, blue: data[2] ?? 0, alpha: (data[3] ?? 0) / 255 };
    };
    const samples: TextSample[] = [];
    for (const element of browser.document.querySelectorAll('*')) {
      const style = browser.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue;
      if (element.matches(':disabled,[aria-disabled="true"]') || element.closest(':disabled,[aria-disabled="true"]'))
        continue;
      if (!Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.textContent?.trim())) continue;
      const ancestors: unknown[] = [];
      for (let ancestor: unknown = element; ancestor; ancestor = (ancestor as { parentElement: unknown }).parentElement)
        ancestors.push(ancestor);
      samples.push({
        element: `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${element.className ? `.${element.className.replaceAll(' ', '.')}` : ''}`,
        color: readColor(style.color),
        backgrounds: ancestors
          .reverse()
          .map((ancestor) => readColor(browser.getComputedStyle(ancestor).backgroundColor)),
      });
    }
    return samples;
  });
  return findContrastViolations(samples);
};
