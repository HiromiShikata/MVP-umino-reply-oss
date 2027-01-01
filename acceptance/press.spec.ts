import { expect, test } from '@playwright/test';
import { assertKeyboardBehavior } from './helpers';
import { installPressProbe, press, pressExpectingResponse } from './press';

const html = (body: string) => `<!doctype html><html><body>${body}</body></html>`;

const silentWavDataUri = (durationSeconds: number): string => {
  const sampleRate = 8_000;
  const sampleCount = sampleRate * durationSeconds;
  const bytes = new Uint8Array(44 + sampleCount);
  const view = new DataView(bytes.buffer);
  const writeAscii = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + sampleCount, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeAscii(36, 'data');
  view.setUint32(40, sampleCount, true);
  return `data:audio/wav;base64,${Buffer.from(bytes).toString('base64')}`;
};

test.beforeEach(async ({ page }) => {
  await installPressProbe(page);
});

test('a fast control responds', async ({ page }) => {
  await page.route('http://localhost/press-fixture/fast', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<button>fast</button>') }),
  );
  await page.goto('http://localhost/press-fixture/fast');
  await page
    .locator('button')
    .evaluate((button) => button.addEventListener('click', () => button.parentElement?.append('changed')));
  await expect(pressExpectingResponse(page, page.getByRole('button', { name: 'fast' }))).resolves.toMatchObject({
    changed: true,
  });
});

test('a slow DOM response fails', async ({ page }) => {
  await page.route('http://localhost/press-fixture/slow', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<button>slow</button>') }),
  );
  await page.goto('http://localhost/press-fixture/slow');
  await page
    .locator('button')
    .evaluate((button) =>
      button.addEventListener('click', () => setTimeout(() => button.parentElement?.append('slow'), 3500)),
    );
  await expect(pressExpectingResponse(page, page.getByRole('button', { name: 'slow' }))).rejects.toThrow(/slow/);
});

test('media playback responds when playback starts, not when progress updates end', async ({ page }) => {
  const source = silentWavDataUri(5);
  await page.route('http://localhost/press-fixture/media', async (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: html(`<button id="play">play</button><audio id="audio" src="${source}"></audio><span id="time"></span>`),
    }),
  );
  await page.goto('http://localhost/press-fixture/media');
  await page.locator('#play').evaluate((button) => {
    const audio = button.parentElement?.querySelector('audio');
    const time = button.parentElement?.querySelector('#time');
    if (!(audio instanceof HTMLAudioElement) || !(time instanceof HTMLElement))
      throw new Error('media fixture missing');
    let progress = 0;
    audio.addEventListener('play', () => {
      button.textContent = 'playing';
      const progressTimer = setInterval(() => audio.dispatchEvent(new Event('timeupdate')), 100);
      audio.addEventListener('ended', () => clearInterval(progressTimer), { once: true });
    });
    audio.addEventListener('timeupdate', () => {
      time.textContent = String(++progress);
    });
    audio.addEventListener('ended', () => {
      button.textContent = 'play';
    });
    button.addEventListener('click', () => void audio.play());
  });

  const result = await pressExpectingResponse(page, page.getByRole('button', { name: 'play' }));

  expect(result.changed).toBe(true);
  expect(result.elapsedMs).not.toBeNull();
  expect(result.elapsedMs).toBeLessThanOrEqual(3000);
  await expect(page.locator('audio')).toHaveJSProperty('paused', false);
});

test('media playback that starts after the limit is slow', async ({ page }) => {
  const source = silentWavDataUri(5);
  await page.route('http://localhost/press-fixture/delayed-media', async (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: html(`<button id="play">play</button><audio id="audio" src="${source}"></audio>`),
    }),
  );
  await page.goto('http://localhost/press-fixture/delayed-media');
  await page.locator('#play').evaluate((button) => {
    const audio = button.parentElement?.querySelector('audio');
    if (!(audio instanceof HTMLAudioElement)) throw new Error('media fixture missing');
    audio.addEventListener('play', () => {
      button.textContent = 'playing';
    });
    button.addEventListener('click', () => setTimeout(() => void audio.play(), 3500));
  });

  await expect(pressExpectingResponse(page, page.getByRole('button', { name: 'play' }))).rejects.toThrow(/slow/);
});

test('continuous DOM changes without media are slow', async ({ page }) => {
  await page.route('http://localhost/press-fixture/continuous-dom', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<button>change</button><span id="status"></span>') }),
  );
  await page.goto('http://localhost/press-fixture/continuous-dom');
  await page.locator('button').evaluate((button) => {
    const status = button.parentElement?.querySelector('#status');
    if (!(status instanceof HTMLElement)) throw new Error('DOM fixture missing');
    button.addEventListener('click', () => {
      const interval = setInterval(() => {
        status.textContent = String(Date.now());
      }, 100);
      setTimeout(() => clearInterval(interval), 4_000);
    });
  });

  await expect(pressExpectingResponse(page, page.getByRole('button', { name: 'change' }))).rejects.toThrow(/slow/);
});

test('a dead control is distinguishable from a no-op press', async ({ page }) => {
  await page.route('http://localhost/press-fixture/dead', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<button>dead</button>') }),
  );
  await page.goto('http://localhost/press-fixture/dead');
  await expect(press(page, page.getByRole('button', { name: 'dead' }))).resolves.toEqual({
    changed: false,
    elapsedMs: null,
  });
  await expect(pressExpectingResponse(page, page.getByRole('button', { name: 'dead' }))).rejects.toThrow(
    /dead control/,
  );
});

test('a quick navigation responds', async ({ page }) => {
  await page.route('http://localhost/press-fixture/link', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<a href="/press-fixture/next">next</a>') }),
  );
  await page.route('http://localhost/press-fixture/next', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<h1>next</h1>') }),
  );
  await page.goto('http://localhost/press-fixture/link');
  await expect(pressExpectingResponse(page, page.getByRole('link', { name: 'next' }))).resolves.toMatchObject({
    changed: true,
  });
});

test('a slow navigation fails', async ({ page }) => {
  await page.route('http://localhost/press-fixture/slow-link', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<a href="/press-fixture/slow-next">slow next</a>') }),
  );
  await page.route('http://localhost/press-fixture/slow-next', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3500));
    await route.fulfill({ contentType: 'text/html', body: html('<h1>slow next</h1>') });
  });
  await page.goto('http://localhost/press-fixture/slow-link');
  await expect(pressExpectingResponse(page, page.getByRole('link', { name: 'slow next' }))).rejects.toThrow(/slow/);
});

test('walkPress records a slow press and continues with the remaining items', async ({ page }) => {
  const { walkPress } = await import('./press');
  const slowMessages: string[] = [];
  await page.route('http://localhost/press-fixture/walk', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<button>slow</button><button>fast</button>') }),
  );
  await page.goto('http://localhost/press-fixture/walk');
  await page
    .locator('button')
    .nth(0)
    .evaluate((button) =>
      button.addEventListener('click', () => setTimeout(() => button.parentElement?.append('slowly changed'), 3500)),
    );
  await page
    .locator('button')
    .nth(1)
    .evaluate((button) => button.addEventListener('click', () => button.parentElement?.append('quickly changed')));

  const slowResult = await walkPress(page, page.getByRole('button', { name: 'slow' }), (message) => {
    slowMessages.push(message);
  });
  const fastResult = await walkPress(page, page.getByRole('button', { name: 'fast' }), (message) => {
    slowMessages.push(message);
  });

  expect(slowResult.changed).toBe(true);
  expect(slowResult.elapsedMs).toBeGreaterThan(3000);
  expect(fastResult.changed).toBe(true);
  expect(slowMessages).toHaveLength(1);
  expect(slowMessages[0]).toContain('slow press');
  expect(slowMessages[0]).toContain('slow');
  expect(slowMessages[0]).toContain('/press-fixture/walk');
});

test('walkPress does not report a fast press', async ({ page }) => {
  const { walkPress } = await import('./press');
  const slowMessages: string[] = [];
  await page.route('http://localhost/press-fixture/walk-fast', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<button>fast walk</button>') }),
  );
  await page.goto('http://localhost/press-fixture/walk-fast');
  await page
    .locator('button')
    .evaluate((button) => button.addEventListener('click', () => button.parentElement?.append('changed')));

  await expect(
    walkPress(page, page.getByRole('button', { name: 'fast walk' }), (message) => slowMessages.push(message)),
  ).resolves.toMatchObject({ changed: true });
  expect(slowMessages).toEqual([]);
});

test('keyboard behavior starts at the top when focus was left after the controls', async ({ page }) => {
  await page.route('http://localhost/keyboard-fixture/controls', async (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: html(
        '<button style="outline: 2px solid blue">first</button><button>second</button><div id="tail">tail</div>',
      ),
    }),
  );
  await page.goto('http://localhost/keyboard-fixture/controls');
  await page.locator('#tail').click();

  await expect(assertKeyboardBehavior(page)).resolves.toBeUndefined();
});

test('keyboard behavior rejects a page without a focusable element', async ({ page }) => {
  await page.route('http://localhost/keyboard-fixture/empty', async (route) =>
    route.fulfill({ contentType: 'text/html', body: html('<div>no controls</div>') }),
  );
  await page.goto('http://localhost/keyboard-fixture/empty');

  await expect(assertKeyboardBehavior(page)).rejects.toThrow();
});
