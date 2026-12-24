import * as valibot from 'valibot';
import { CONDITION_KIND_NUMBER, build_draft_condition, create_off_number_condition, number_condition_schema, read_condition_draft, type condition_draft, type drafted_condition_kind, type filter_condition } from '../../../kernel';
import { CONDITION_FILTER_FIELD_NAMES, read_filter_field_kind, type condition_filter_field_name } from './media_filter_field_lists';
import { media_filter_record_schema, type media_filter_record } from './media_filter_record';

/** What the filter panel holds while the filters are being changed. */
export interface media_filter_drafts {
  readonly conditions: Readonly<Record<condition_filter_field_name, condition_draft>>;
  readonly studio_role: media_filter_record['studio_role'];
}

export function read_media_filter_drafts(filters: media_filter_record): media_filter_drafts {
  const condition_drafts = CONDITION_FILTER_FIELD_NAMES.map((field_name) => [field_name, read_condition_draft(filters[field_name])] as const);
  return { conditions: Object.fromEntries(condition_drafts) as media_filter_drafts['conditions'], studio_role: filters.studio_role };
}

/** The condition a draft of the panel stands for. Two empty number boxes are a filter that is off, not an unfinished range. */
export function read_draft_condition(condition_kind: drafted_condition_kind, draft: condition_draft): filter_condition {
  if (condition_kind === CONDITION_KIND_NUMBER && `${draft.lower_text}${draft.upper_text}`.trim() === '') {
    return { ...create_off_number_condition(), include_missing: draft.include_missing };
  }
  return build_draft_condition(condition_kind, draft);
}

/** False while only one edge of a range is written, or while the lower edge is above the upper edge. */
export function is_number_draft_valid(draft: condition_draft): boolean {
  return valibot.is(number_condition_schema, read_draft_condition(CONDITION_KIND_NUMBER, draft));
}

/** The record to store, or null while a number range is invalid. What the panel does not edit (the title) stays as stored. */
export function build_media_filters(drafts: media_filter_drafts, stored_filters: media_filter_record): media_filter_record | null {
  const written_conditions = CONDITION_FILTER_FIELD_NAMES.map((field_name) => [field_name, read_draft_condition(read_filter_field_kind(field_name), drafts.conditions[field_name])] as const);
  const parsed_filters = valibot.safeParse(media_filter_record_schema, { ...stored_filters, ...Object.fromEntries(written_conditions), studio_role: drafts.studio_role });
  return parsed_filters.success ? parsed_filters.output : null;
}
