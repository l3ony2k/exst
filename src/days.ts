export const DAY = 86_400_000;
/** Days are cut at midnight in UTC+8, all year: no summer time to think about. */
export const OFFSET = 8 * 3_600_000;
export const dayOf = (at: number) => new Date(at + OFFSET).toISOString().slice(0, 10);
export const timeOf = (at: number) => new Date(at + OFFSET).toISOString().slice(11, 16);

/** Days as whole numbers, to count with. */
export const toNum = (day: string) => Date.parse(day) / DAY;
export const toDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function parts(n: number) {
  const d = new Date(n * DAY);
  const m = d.getUTCMonth();
  return { y: d.getUTCFullYear(), m, mon: MONTHS[m]!, day: d.getUTCDate(), wd: WEEK[d.getUTCDay()]! };
}

/** More lines than this from one source on one day become one line, a pile. */
export const PILE = 10;

/** Days of the month as two digits, so that they line up. */
export const two = (n: number) => String(n).padStart(2, '0');
