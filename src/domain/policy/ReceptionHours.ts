export interface ReceptionHours {
  readonly open: string;
  readonly close: string;
}

const JST_OFFSET_MINUTES = 9 * 60;
const MINUTES_PER_DAY = 24 * 60;

const toMinutes = (clock: string): number => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(clock);
  if (match === null) throw new Error(`Invalid reception clock time: ${clock}`);
  return Number(match[1]) * 60 + Number(match[2]);
};

export const jstMinutesOfDay = (utcIso: string): number => {
  const date = new Date(utcIso);
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes();
  return (utcMinutes + JST_OFFSET_MINUTES) % MINUTES_PER_DAY;
};

export const isWithinReceptionHours = (utcIso: string, hours: ReceptionHours): boolean => {
  const now = jstMinutesOfDay(utcIso);
  return now >= toMinutes(hours.open) && now < toMinutes(hours.close);
};
