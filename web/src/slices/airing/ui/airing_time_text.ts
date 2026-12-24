import { MILLISECONDS_PER_SECOND } from '../../../kernel';

// Intl owns these two option names.
const DATE_STYLE_OPTION_NAME = 'dateStyle';
const TIME_STYLE_OPTION_NAME = 'timeStyle';

// The device's own locale and time zone, so the hour reads the way the person's clock does.
const airing_time_formatter = new Intl.DateTimeFormat(undefined, { [DATE_STYLE_OPTION_NAME]: 'medium', [TIME_STYLE_OPTION_NAME]: 'short' });

export function format_airing_time(airing_at_seconds: number): string {
  return airing_time_formatter.format(airing_at_seconds * MILLISECONDS_PER_SECOND);
}
