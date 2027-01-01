const JAPAN_OFFSET = '+09:00';
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

const japanDayStartMilliseconds = (day: string): number => Date.parse(`${day}T00:00:00.000${JAPAN_OFFSET}`);

export const japanDayStart = (day: string): string => new Date(japanDayStartMilliseconds(day)).toISOString();

export const japanDayEndExclusive = (day: string): string =>
  new Date(japanDayStartMilliseconds(day) + DAY_MILLISECONDS).toISOString();
