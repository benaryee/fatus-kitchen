const DAY_MS = 86_400_000;
function parseDate(date: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error('Expected YYYY-MM-DD.');
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}
function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
export interface DispatchSchedule {
  shipDate: string;
  cutoffDate: string;
  cutoffTimeLocal: '12:00';
  timezone: 'America/Chicago';
  holidayAdjusted: boolean;
}
export function centralLocalParts(now: Date): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return {
    date: `${value('year')}-${value('month')}-${value('day')}`,
    time: `${value('hour')}:${value('minute')}`,
  };
}
export function selectTuesdayDispatch(
  orderDateLocal: string,
  orderTimeLocal: string,
  holidayBlackoutDates: string[],
): DispatchSchedule {
  const orderDate = parseDate(orderDateLocal);
  const day = orderDate.getUTCDay();
  let candidate = addDays(orderDate, (2 - day + 7) % 7);
  let cutoff = addDays(candidate, -2);
  const afterCutoff =
    orderDateLocal > formatDate(cutoff) ||
    (orderDateLocal === formatDate(cutoff) && orderTimeLocal > '12:00');
  if (afterCutoff) {
    candidate = addDays(candidate, 7);
    cutoff = addDays(candidate, -2);
  }
  const blackouts = new Set(holidayBlackoutDates);
  let holidayAdjusted = false;
  while (blackouts.has(formatDate(candidate))) {
    candidate = addDays(candidate, 7);
    cutoff = addDays(candidate, -2);
    holidayAdjusted = true;
  }
  return {
    shipDate: formatDate(candidate),
    cutoffDate: formatDate(cutoff),
    cutoffTimeLocal: '12:00',
    timezone: 'America/Chicago',
    holidayAdjusted,
  };
}
export function nextTuesdayDispatch(now: Date, holidayBlackoutDates: string[]): DispatchSchedule {
  const local = centralLocalParts(now);
  return selectTuesdayDispatch(local.date, local.time, holidayBlackoutDates);
}
