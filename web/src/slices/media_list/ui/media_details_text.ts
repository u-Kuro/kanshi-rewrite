import { DURATION_PART_SEPARATOR, HOURS_SUFFIX, MINUTES_PER_HOUR, MINUTES_SUFFIX, resolve_label } from '../../../kernel';
import type { media_card_model } from '../core/media_card_model';
import type { media_details_model } from '../core/media_details_model';
import { resolve_missing_fact_text } from './media_card_text';
import {
  DETAILS_COMPACT_NOTATION,
  DETAILS_MAXIMUM_DECIMALS_OPTION,
  DETAILS_NUMBER_LOCALE,
  DETAILS_PERCENT_PER_SCORE_POINT,
  DETAILS_MAXIMUM_DECIMALS,
  DETAILS_TAG_RANK_SEPARATOR,
  DETAILS_TAG_RANK_SUFFIX,
} from './media_details_constants';

const score_formatter = new Intl.NumberFormat(DETAILS_NUMBER_LOCALE, { [DETAILS_MAXIMUM_DECIMALS_OPTION]: DETAILS_MAXIMUM_DECIMALS });

/** The score out of 10 after a star, with a ? when the entry has no score, as the old popup showed it. */
export function format_details_score(card: media_card_model): string {
  const has_score = card.weighted_score !== null && card.weighted_score > 0;
  const score_text = has_score ? score_formatter.format(card.weighted_score / DETAILS_PERCENT_PER_SCORE_POINT) : resolve_label('media_score_missing');
  return `${resolve_label('media_score_mark')} ${score_text}`;
}

const popularity_formatter = new Intl.NumberFormat(DETAILS_NUMBER_LOCALE, {
  notation: DETAILS_COMPACT_NOTATION,
  [DETAILS_MAXIMUM_DECIMALS_OPTION]: DETAILS_MAXIMUM_DECIMALS,
});

/** The popularity, shortened from a thousand up (12.3K). */
export function format_details_popularity(details: media_details_model): string {
  return popularity_formatter.format(details.popularity);
}

/** The format and, in parentheses, the country of origin. */
export function format_details_format(details: media_details_model): string {
  const format_text = details.format_label_key === null ? resolve_missing_fact_text() : resolve_label(details.format_label_key);
  return details.country_of_origin === null ? format_text : `${format_text} (${details.country_of_origin})`;
}

/** The season then the year, whichever of them the entry has. */
export function format_details_season(details: media_details_model): string {
  const season_parts: string[] = [];
  if (details.season_label_key !== null) {
    season_parts.push(resolve_label(details.season_label_key));
  }
  if (details.shown_year !== null) {
    season_parts.push(String(details.shown_year));
  }
  return season_parts.length === 0 ? resolve_missing_fact_text() : season_parts.join(' ');
}

/** The release status as written by the label, or N/A when the entry has none. */
export function format_details_release_status(details: media_details_model): string {
  return details.release_status_label_key === null ? resolve_missing_fact_text() : resolve_label(details.release_status_label_key);
}

/** One tag as its name, followed by its rank in percent when it has one, as the old popup wrote it. */
function format_details_tag(tag: media_details_model['tags'][number]): string {
  const has_rank = tag.rank > 0;
  return has_rank ? `${tag.name}${DETAILS_TAG_RANK_SEPARATOR}${String(tag.rank)}${DETAILS_TAG_RANK_SUFFIX}` : tag.name;
}

/** The text of every tag chip, in the order of the entry. */
export function format_details_tag_chips(details: media_details_model): readonly string[] {
  return details.tags.map(format_details_tag);
}

function format_volume_count(volume_count: number): string {
  return `${String(volume_count)} ${resolve_label(volume_count === 1 ? 'media_volume_one' : 'media_volume_many')}`;
}

function list_run_time_part(amount: number, suffix: string): readonly string[] {
  return amount > 0 ? [`${String(amount)}${suffix}`] : [];
}

/** A run time in hours and minutes, without whichever of them is zero (24m, 1h 30m, 1h). */
function format_run_time(total_minutes: number): string {
  const hour_parts = list_run_time_part(Math.floor(total_minutes / MINUTES_PER_HOUR), HOURS_SUFFIX);
  const minute_parts = list_run_time_part(total_minutes % MINUTES_PER_HOUR, MINUTES_SUFFIX);
  return [...hour_parts, ...minute_parts].join(DURATION_PART_SEPARATOR);
}

/** The volume count of a manga or the run time of anything else, or null when the entry has none. */
export function format_details_length(details: media_details_model): string | null {
  const amount = details.is_manga ? details.volumes : details.duration_minutes;
  if (amount === null || amount <= 0) {
    return null;
  }
  return details.is_manga ? format_volume_count(amount) : format_run_time(amount);
}
