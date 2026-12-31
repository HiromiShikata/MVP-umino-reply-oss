export const DEFAULT_VISITOR_REQUESTS_PER_MINUTE = 10;

const WINDOW_MILLISECONDS = 60_000;

export const visitorRequestWindowStart = (nowIso: string): string =>
  new Date(Date.parse(nowIso) - WINDOW_MILLISECONDS).toISOString();
