import { hide_media_in_category, show_media_in_category, type category_record } from '../../categories';

/** Hiding and showing one entry, bound to the chosen category, so that a view only has to name the entry. */
export interface category_visibility_actions {
  readonly hide_media: (media_id: number) => Promise<category_record>;
  readonly show_media: (media_id: number) => Promise<category_record>;
}

export function create_category_visibility_actions(database: IDBDatabase, category_id: string): category_visibility_actions {
  return {
    hide_media: (media_id) => hide_media_in_category(database, category_id, media_id),
    show_media: (media_id) => show_media_in_category(database, category_id, media_id),
  };
}
