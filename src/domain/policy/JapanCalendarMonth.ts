const JAPAN_OFFSET_MS = 9 * 60 * 60 * 1000;

export const japanCalendarMonth = (utcIso: string): { fromIso: string; toIso: string } => {
  const japanDate = new Date(Date.parse(utcIso) + JAPAN_OFFSET_MS);
  const year = japanDate.getUTCFullYear();
  const month = japanDate.getUTCMonth();
  const startOfMonthInJapan = (monthYear: number, monthIndex: number): string =>
    new Date(Date.UTC(monthYear, monthIndex, 1) - JAPAN_OFFSET_MS).toISOString();
  return {
    fromIso: startOfMonthInJapan(year, month),
    toIso: startOfMonthInJapan(year, month + 1),
  };
};
