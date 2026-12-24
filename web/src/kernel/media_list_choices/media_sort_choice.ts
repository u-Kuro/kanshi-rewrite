import * as valibot from 'valibot';
import { SORT_DIRECTIONS, SORT_KEYS } from './media_sort_choice_constants';

export type media_sort_key = (typeof SORT_KEYS)[number];
export type media_sort_direction = (typeof SORT_DIRECTIONS)[number];

/** One sort: the key and the direction, as the user picks them. */
export const media_sort_choice_schema = valibot.strictObject({
  sort_key: valibot.picklist(SORT_KEYS),
  sort_direction: valibot.picklist(SORT_DIRECTIONS),
});
export type media_sort_choice = Readonly<valibot.InferOutput<typeof media_sort_choice_schema>>;
