import { LABEL_TEXTS } from './label_texts';
import type { label_key } from './label_texts';

function list_record_keys<key_name extends string>(record: Readonly<Record<key_name, string>>): readonly key_name[] {
  return Object.keys(record) as key_name[];
}

export const LABEL_KEYS: readonly label_key[] = list_record_keys(LABEL_TEXTS);

export function resolve_label(label_key: label_key): string {
  return LABEL_TEXTS[label_key];
}
