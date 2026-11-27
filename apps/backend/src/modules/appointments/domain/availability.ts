export const SLOT_MINUTES = 30;
export const SLOT_MS = SLOT_MINUTES * 60000;
export const DAY_MS = 86400000;
const MINUTES_PER_DAY = 1440;
const BOGOTA_OFFSET_MS = 5 * 3600000;

export interface WorkingPeriod { weekday: number; startMinute: number; endMinute: number; }

export const DEFAULT_WORKING_PERIODS: WorkingPeriod[] = [1, 2, 3, 4, 5]
  .map(weekday => ({ weekday, startMinute: 480, endMinute: 1020 }));

export function bogotaDate(value: Date) {
  return new Date(value.getTime() - BOGOTA_OFFSET_MS).toISOString().slice(0, 10);
}

export function bogotaDayRange(date: string) {
  const start = new Date(date + 'T00:00:00-05:00');
  return { gte: start, lt: new Date(start.getTime() + DAY_MS) };
}

export function dateOnly(date: string) { return new Date(date + 'T00:00:00.000Z'); }

export function weekdayForDate(date: string) { return dateOnly(date).getUTCDay() || 7; }

export function inWorkingPeriods(startsAt: Date, periods: WorkingPeriod[]) {
  const local = new Date(startsAt.getTime() - BOGOTA_OFFSET_MS);
  const weekday = local.getUTCDay() || 7;
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  return periods.some(period => period.weekday === weekday &&
    period.startMinute <= minute && minute + SLOT_MINUTES <= period.endMinute);
}

export function validWorkingPeriods(periods: WorkingPeriod[]) {
  const ordered = [...periods].sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute);
  return ordered.every((period, index) => {
    const previous = ordered[index - 1];
    return Number.isInteger(period.weekday) && period.weekday >= 1 && period.weekday <= 7 &&
      period.startMinute >= 0 && period.endMinute <= MINUTES_PER_DAY &&
      period.startMinute % SLOT_MINUTES === 0 && period.endMinute % SLOT_MINUTES === 0 &&
      period.startMinute < period.endMinute &&
      (!previous || previous.weekday !== period.weekday || previous.endMinute <= period.startMinute);
  });
}
