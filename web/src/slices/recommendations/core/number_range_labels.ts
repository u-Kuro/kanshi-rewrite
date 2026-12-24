import { resolve_label } from '../../../kernel';
import { MISSING_BOUNDARY_TEXT_MESSAGE, RANGE_BOUNDS_SEPARATOR, RANGE_LABEL_MAX_DECIMAL_PLACES, RANGE_WORD_SEPARATOR } from './number_range_labels_constants';

function boundary_texts(cuts: Float64Array, decimal_places: number): readonly string[] {
  return Array.from(cuts, (cut) => cut.toFixed(decimal_places));
}

function every_text_differs(texts: readonly string[]): boolean {
  return new Set(texts).size === texts.length;
}

/** The boundary texts with the fewest decimals, from the starting decimals up to the maximum, that keep every boundary apart. */
function distinct_boundary_texts(starting_decimal_places: number, cuts: Float64Array): readonly string[] {
  const candidate_decimal_places = Array.from(
    { length: RANGE_LABEL_MAX_DECIMAL_PLACES - starting_decimal_places + 1 },
    (_unused, extra_decimal_places) => starting_decimal_places + extra_decimal_places,
  );
  const distinct_texts = candidate_decimal_places.map((decimal_places) => boundary_texts(cuts, decimal_places)).find(every_text_differs);
  return distinct_texts ?? boundary_texts(cuts, RANGE_LABEL_MAX_DECIMAL_PLACES);
}

/**
 * The label of every bin of a clustering, by bin position (the position counts the boundaries below a value): the first bin is worded
 * from below, the last from above, and a middle bin reads low - high, so the cuts 12 and 24.5 give Under 12, 12 - 24.5 and 24.5 or more.
 * The row of bins tells which side of a boundary a value on it falls in, so a label does not. Every boundary is written with the same
 * decimals: the starting decimals of the column, or more when two boundaries would read the same.
 */
export function number_range_labels(cuts: Float64Array, starting_decimal_places: number): readonly string[] {
  if (cuts.length === 0) {
    return [resolve_label('range_any_value')];
  }
  const texts = distinct_boundary_texts(starting_decimal_places, cuts);
  const last_bin_position = cuts.length;
  return Array.from({ length: cuts.length + 1 }, (_unused, bin_position) => {
    if (bin_position === 0) {
      return `${resolve_label('range_under')}${RANGE_WORD_SEPARATOR}${number_text_at(texts, 0)}`;
    }
    if (bin_position === last_bin_position) {
      return `${number_text_at(texts, bin_position - 1)}${RANGE_WORD_SEPARATOR}${resolve_label('range_or_more')}`;
    }
    return `${number_text_at(texts, bin_position - 1)}${RANGE_BOUNDS_SEPARATOR}${number_text_at(texts, bin_position)}`;
  });
}

function number_text_at(texts: readonly string[], position: number): string {
  const text = texts[position];
  if (text === undefined) {
    throw new Error(MISSING_BOUNDARY_TEXT_MESSAGE);
  }
  return text;
}
