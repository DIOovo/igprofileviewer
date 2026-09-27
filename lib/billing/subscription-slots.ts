/**
 * Pure calendar helpers for yearly-subscription monthly credit slices.
 *
 * The annual billing period and the monthly credit period are two different
 * things. Each yearly entitlement is split into 12 calendar-month slices, each
 * anchored to the *original* annual start (annual_start + N months) so month-end
 * dates never drift. This mirrors PostgreSQL's `timestamptz + interval 'N months'`
 * clamping rules so the scheduler and the SQL grant stay in lockstep.
 */

/** Number of month-long slices a yearly entitlement is divided into. */
export const YEARLY_SLICE_COUNT = 12;

/** Days in a given UTC month (handles leap years). */
function daysInMonth(year: number, month: number): number {
  // `month` is 0-based here.
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/**
 * Adds `months` to `date`, clamping the day-of-month to the target month's length
 * (Jan 31 + 1 month -> Feb 28/29, never Mar 2/3). Equivalent to PostgreSQL
 * `date + interval 'N months'`.
 */
export function addMonthsClamped(date: Date, months: number): Date {
  const targetYear = date.getUTCFullYear();
  const targetMonth = date.getUTCMonth() + months;
  const target = new Date(Date.UTC(targetYear, targetMonth, 1));
  const lastDay = daysInMonth(target.getUTCFullYear(), target.getUTCMonth());
  return new Date(Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    Math.min(date.getUTCDate(), lastDay),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
    date.getUTCMilliseconds(),
  ));
}

/**
 * Stable idempotency key for a monthly slice start: the UTC calendar date
 * (`YYYY-MM-DD`). The webhook and the scheduler both use this so their slice-0
 * grant dedupes against each other.
 */
export function slotKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export interface MonthlySlot {
  /** Inclusive slice start, anchored to the annual start. */
  start: Date;
  /** Exclusive slice end, clamped to the annual period end. */
  end: Date;
  /** Zero-based slice index (0..11). */
  index: number;
}

/**
 * Returns the monthly slot that contains `now` within an annual period, or null
 * when the period has not started or has already ended.
 */
export function monthlySlotFor(
  annualStart: Date,
  annualEnd: Date,
  now: Date,
): MonthlySlot | null {
  if (now.getTime() < annualStart.getTime()) return null;
  if (now.getTime() >= annualEnd.getTime()) return null;

  let index = 0;
  while (
    index < YEARLY_SLICE_COUNT
    && addMonthsClamped(annualStart, index + 1).getTime() <= now.getTime()
  ) {
    index += 1;
  }

  const start = addMonthsClamped(annualStart, index);
  let end = addMonthsClamped(annualStart, index + 1);
  if (end.getTime() > annualEnd.getTime()) end = annualEnd;
  if (start.getTime() >= end.getTime()) return null;

  return { start, end, index };
}
