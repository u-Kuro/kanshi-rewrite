export const MILLISECONDS_PER_SECOND = 1000;
export const MILLISECONDS_PER_MINUTE = 60_000;
export const MONTHS_PER_YEAR = 12;
/** Any year works: the longest month, January, has the same length in every year. */
const MONTH_LENGTH_REFERENCE_YEAR = 2001;
/** The most days a calendar month has, read from the calendar as the day before 1 February. */
export const LONGEST_MONTH_DAY_COUNT = new Date(Date.UTC(MONTH_LENGTH_REFERENCE_YEAR, 1, 0)).getUTCDate();
export const HOURS_PER_DAY = 24;
