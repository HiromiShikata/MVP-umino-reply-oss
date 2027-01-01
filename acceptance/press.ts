import { expect, type Locator, type Page, type Request } from '@playwright/test';
import { judgePress, PRESS_LIMIT_MS } from './press-judgement.mjs';

type ProbeState = {
  pressedAt: number | null;
  lastChangeAt: number | null;
  pending: number;
  mediaStarted: boolean;
  loading: boolean;
};

const PROBE_KEY = '__acceptance_press_probe__';
const QUIET_MS = 500;
const NO_CHANGE_WAIT_MS = PRESS_LIMIT_MS + 1_000;
const SETTLE_LIMIT_MS = 20_000;

const navigationsInFlight = new WeakMap<Page, Set<Request>>();

export const installPressProbe = async (page: Page): Promise<void> => {
  if (navigationsInFlight.has(page)) return;
  const inFlight = new Set<Request>();
  navigationsInFlight.set(page, inFlight);
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) inFlight.add(request);
  });
  page.on('requestfinished', (request) => inFlight.delete(request));
  page.on('requestfailed', (request) => inFlight.delete(request));
  await page.addInitScript((key) => {
    const now = () => performance.timeOrigin + performance.now();
    const read = (): {
      pressedAt: number | null;
      lastChangeAt: number | null;
      pending: number;
      mediaStarted: boolean;
    } =>
      JSON.parse(
        sessionStorage.getItem(key) ?? '{"pressedAt":null,"lastChangeAt":null,"pending":0,"mediaStarted":false}',
      );
    const update = (change: (state: ReturnType<typeof read>) => void) => {
      const state = read();
      change(state);
      sessionStorage.setItem(key, JSON.stringify(state));
    };
    const markChange = () =>
      update((state) => {
        if (state.pressedAt !== null && !state.mediaStarted) state.lastChangeAt = now();
      });
    update((state) => {
      state.pending = 0;
      state.mediaStarted = false;
    });
    markChange();
    document.addEventListener(
      'pointerdown',
      () =>
        update((state) => {
          state.pressedAt = now();
          state.lastChangeAt = null;
          state.mediaStarted = false;
        }),
      true,
    );
    document.addEventListener(
      'playing',
      () =>
        update((state) => {
          if (state.pressedAt !== null) {
            state.lastChangeAt = now();
            state.mediaStarted = true;
          }
        }),
      true,
    );
    new MutationObserver(markChange).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    const addPending = (amount: number) => {
      update((state) => {
        state.pending = Math.max(0, state.pending + amount);
      });
      markChange();
    };
    const originalFetch = window.fetch.bind(window);
    window.fetch = (...args) => {
      addPending(1);
      return originalFetch(...args).finally(() => addPending(-1));
    };
    const originalSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (...args) {
      addPending(1);
      this.addEventListener('loadend', () => addPending(-1), { once: true });
      originalSend.apply(this, args);
    };
  }, PROBE_KEY);
};

const readProbe = async (page: Page): Promise<ProbeState | null> => {
  try {
    return await page.evaluate((key) => {
      const stored = JSON.parse(sessionStorage.getItem(key) ?? '{"pressedAt":null,"lastChangeAt":null,"pending":0}');
      return { ...stored, loading: document.readyState !== 'complete' };
    }, PROBE_KEY);
  } catch {
    return null;
  }
};

const waitForJudgement = async (page: Page) => {
  const deadline = Date.now() + SETTLE_LIMIT_MS;
  let quietSince: number | null = null;
  let seenChangeAt: number | null = null;
  let pressedAt: number | null = null;
  for (;;) {
    const state = await readProbe(page);
    const now = Date.now();
    pressedAt = state?.pressedAt ?? pressedAt;
    const busy = !state || state.loading || state.pending > 0 || (navigationsInFlight.get(page)?.size ?? 0) > 0;
    if (busy || state.lastChangeAt !== seenChangeAt) {
      quietSince = null;
      seenChangeAt = state?.lastChangeAt ?? seenChangeAt;
    } else {
      quietSince ??= now;
      const waitedForChange = pressedAt === null || now - pressedAt >= NO_CHANGE_WAIT_MS;
      if (now - quietSince >= QUIET_MS && (seenChangeAt !== null || waitedForChange))
        return judgePress({ pressedAt, lastChangeAt: seenChangeAt, settled: true, limitMs: PRESS_LIMIT_MS });
    }
    if (now >= deadline)
      return judgePress({ pressedAt, lastChangeAt: seenChangeAt, settled: false, limitMs: PRESS_LIMIT_MS });
    await page.waitForTimeout(50);
  }
};

const reportSlowPress = (message: string): void => {
  expect.soft(false, message).toBe(true);
};

export const walkPress = async (
  page: Page,
  locator: Locator,
  reportSlow: (message: string) => void = reportSlowPress,
): Promise<{ changed: boolean; elapsedMs: number | null }> => {
  const ariaLabel = await locator.getAttribute('aria-label');
  const controlLabel = (ariaLabel?.trim() || (await locator.innerText()).trim()).slice(0, 60);
  const pagePath = new URL(page.url()).pathname;
  await page.evaluate((key) => sessionStorage.removeItem(key), PROBE_KEY);
  await locator.click();
  const { verdict, elapsedMs } = await waitForJudgement(page);
  if (verdict === 'slow') {
    reportSlow(
      `slow press: the page changed ${Math.round(elapsedMs ?? 0)} ms after it (press on 「${controlLabel}」 at ${pagePath})`,
    );
    return { changed: true, elapsedMs };
  }
  if (verdict === 'unsettled') throw new Error('unsettled press: the page never became quiet');
  if (verdict === 'not-pressed') throw new Error('the press never reached the page');
  return { changed: verdict === 'responded', elapsedMs };
};

export const press = async (page: Page, locator: Locator) => {
  await page.evaluate((key) => sessionStorage.removeItem(key), PROBE_KEY);
  await locator.click();
  const { verdict, elapsedMs } = await waitForJudgement(page);
  if (verdict === 'slow') throw new Error(`slow press: the page changed ${Math.round(elapsedMs ?? 0)} ms after it`);
  if (verdict === 'unsettled') throw new Error('unsettled press: the page never became quiet');
  if (verdict === 'not-pressed') throw new Error('the press never reached the page');
  return { changed: verdict === 'responded', elapsedMs };
};

export const pressExpectingResponse = async (page: Page, locator: Locator) => {
  const result = await press(page, locator);
  if (!result.changed) throw new Error('dead control: the press caused nothing');
  return result;
};
