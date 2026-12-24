import { ANILIST_ENTITY_ID_FIELD, ANILIST_PROGRESS_VOLUMES_FIELD } from '..';

/** The entry of a save answer, as AniList sends it. The caller names the status, which the user list slice owns. */
export function answered_entry_of(edit: { readonly media_id: number; readonly progress: number }, list_status: string) {
  return {
    media: { [ANILIST_ENTITY_ID_FIELD]: edit.media_id },
    progress: edit.progress,
    [ANILIST_PROGRESS_VOLUMES_FIELD]: 0,
    score: 0,
    status: list_status,
  };
}
