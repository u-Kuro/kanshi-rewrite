import * as valibot from 'valibot';
import { EMPTY_CONDITION_DRAFT, build_draft_condition, is_filter_condition_active, type condition_draft } from '../../../kernel';
import { CUSTOM_DISLIKE_FIELD_KINDS } from './custom_dislike_fields';
import type { custom_dislike_field_name } from './custom_dislike_fields';
import { custom_dislike_record_schema } from './custom_dislike_record';
import type { custom_dislike_record } from './custom_dislike_record';
import type { custom_dislike_strength } from './custom_dislike_strengths';

/** What the editor holds while a dislike is being written. The number edges stay text until they are saved. */
export interface custom_dislike_draft extends condition_draft {
  readonly field_name: custom_dislike_field_name;
  readonly strength: custom_dislike_strength;
}

export function create_custom_dislike_draft(field_name: custom_dislike_field_name, strength: custom_dislike_strength): custom_dislike_draft {
  return { field_name, strength, ...EMPTY_CONDITION_DRAFT };
}

/** The record to store, or null while the draft is incomplete, invalid or would match nothing (D141). */
export function build_custom_dislike(draft: custom_dislike_draft): custom_dislike_record | null {
  const parsed_record = valibot.safeParse(custom_dislike_record_schema, {
    field_name: draft.field_name,
    strength: draft.strength,
    condition: build_draft_condition(CUSTOM_DISLIKE_FIELD_KINDS[draft.field_name], draft),
  });
  return parsed_record.success && is_filter_condition_active(parsed_record.output.condition) ? parsed_record.output : null;
}
