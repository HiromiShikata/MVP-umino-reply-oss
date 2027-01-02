const MINUTES_PER_DAY = 24 * 60;
const WINDOW_MINUTES = 60;
const JST_OFFSET_MINUTES = 9 * 60;

const clock = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export const minutesUntilWindow = (seedMinute, open) => (open - seedMinute + MINUTES_PER_DAY) % MINUTES_PER_DAY;

export const closedLineHoursAt = (seedEpochMs) => {
  const seedMinute = (Math.floor(seedEpochMs / 60000) + JST_OFFSET_MINUTES) % MINUTES_PER_DAY;
  let best = null;
  for (let open = 0; open + WINDOW_MINUTES < MINUTES_PER_DAY; open += 1) {
    const close = open + WINDOW_MINUTES;
    if (seedMinute >= open && seedMinute < close) continue;
    if (best === null || minutesUntilWindow(seedMinute, open) > minutesUntilWindow(seedMinute, best)) best = open;
  }
  if (best === null) throw new Error('No closed window fits the seeding time.');
  return { open: clock(best), close: clock(best + WINDOW_MINUTES) };
};
