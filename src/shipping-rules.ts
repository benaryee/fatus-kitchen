const DAY_MS = 86_400_000;
function parseDate(date: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new Error('Expected YYYY-MM-DD local calendar date.');
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}
function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}
export interface ShippingCalendarInput {
  orderDateLocal: string;
  orderTimeLocal: string;
  holidayBlackoutDates: string[];
}
export interface ShippingCalendarResult {
  shipDate: string;
  cutoffDate: string;
  cutoffTimeLocal: '12:00';
  timezone: 'America/Chicago';
  holidayAdjusted: boolean;
}
export function selectTuesdayShipDate(input: ShippingCalendarInput): ShippingCalendarResult {
  const orderDate = parseDate(input.orderDateLocal);
  const day = orderDate.getUTCDay();
  let candidate = addDays(orderDate, (2 - day + 7) % 7);
  let cutoff = addDays(candidate, -2);
  const afterCutoff =
    input.orderDateLocal > formatDate(cutoff) ||
    (input.orderDateLocal === formatDate(cutoff) && input.orderTimeLocal > '12:00');
  if (afterCutoff) {
    candidate = addDays(candidate, 7);
    cutoff = addDays(candidate, -2);
  }
  let holidayAdjusted = false;
  const blackouts = new Set(input.holidayBlackoutDates);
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
