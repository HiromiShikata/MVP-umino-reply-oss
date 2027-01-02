export const nextNotificationAttemptAt = (attemptCount: number, nowIso: string): string | null => {
  const minutes = [1, 2, 5, 15, 30][attemptCount - 1];
  return minutes === undefined ? null : new Date(Date.parse(nowIso) + minutes * 60_000).toISOString();
};
