import { MEDIA_RELEASE_STATUS, MEDIA_TYPE, MILLISECONDS_PER_SECOND } from '../../../kernel';
import { USER_LIST_STATUSES } from '../../user_list';
import type { media_entry_record } from '../../catalog';
import {
  ADAPTATION_RELATION_TYPES,
  ADAPTATION_RELEASE_STATUSES,
  ANIME_ADAPTATION_FORMATS,
  CLOSED_USER_STATUSES,
  PREQUEL_RELATION_TYPES,
  SEEN_THROUGH_USER_STATUSES,
  UNSEEN_USER_STATUSES,
} from './media_filter_constants';
import { index_subjects_by_media_id, type media_filter_subject } from './media_filter_subject';

/** The part of a stored airing row the released episode count reads. The app passes the rows in, because the airing slice already depends on this one. */
export interface relation_airing_row {
  readonly media_id: number;
  readonly episode: number;
  readonly airing_at_seconds: number;
}

/** Everything the relation switches read beyond the subject itself. */
export interface media_relation_sources {
  readonly subjects: readonly media_filter_subject[];
  readonly airing_rows: readonly relation_airing_row[];
  readonly now_ms: number;
}

export interface media_relation_index {
  readonly subjects_by_media_id: ReadonlyMap<number, media_filter_subject>;
  /** Per media, the highest episode the airing rows show as released. */
  readonly released_episodes_by_media_id: ReadonlyMap<number, number>;
}

interface relation_context {
  readonly relation_index: media_relation_index;
}

/** A released episode is one that has aired, or one before the soonest upcoming row. */
function index_released_episodes(airing_rows: readonly relation_airing_row[], now_ms: number): ReadonlyMap<number, number> {
  const released_episodes = new Map<number, number>();
  const next_rows = new Map<number, relation_airing_row>();
  const raise_released = (media_id: number, episode: number) => released_episodes.set(media_id, Math.max(released_episodes.get(media_id) ?? 0, episode));
  for (const row of airing_rows.toSorted((first, second) => first.airing_at_seconds - second.airing_at_seconds || first.episode - second.episode)) {
    if (row.airing_at_seconds * MILLISECONDS_PER_SECOND <= now_ms) {
      raise_released(row.media_id, row.episode);
    } else if (!next_rows.has(row.media_id)) {
      next_rows.set(row.media_id, row);
    }
  }
  for (const next_row of next_rows.values()) {
    raise_released(next_row.media_id, next_row.episode - 1);
  }
  return released_episodes;
}

export function index_media_relations(sources: media_relation_sources): media_relation_index {
  return {
    subjects_by_media_id: index_subjects_by_media_id(sources.subjects),
    released_episodes_by_media_id: index_released_episodes(sources.airing_rows, sources.now_ms),
  };
}

/** The related media of the given relation types that the library holds. A relation to a media it does not hold says nothing. */
function list_related_subjects(subject: media_filter_subject, relation_types: readonly string[], relation_index: media_relation_index): readonly media_filter_subject[] {
  return subject.entry.relations
    .filter((relation) => relation_types.includes(relation.relation_type))
    .map((relation) => relation_index.subjects_by_media_id.get(relation.related_media_id))
    .filter((related) => related !== undefined);
}

function has_user_status(subject: media_filter_subject, statuses: readonly string[]): boolean {
  return subject.user_entry !== null && statuses.includes(subject.user_entry.list_status);
}

function is_seen(subject: media_filter_subject): boolean {
  return subject.user_entry !== null && !has_user_status(subject, UNSEEN_USER_STATUSES);
}

/** A prequel less popular than the title (a special or an extra) neither blocks nor unblocks it. */
export function has_unseen_prequel(subject: media_filter_subject, context: relation_context): boolean {
  const main_prequels = list_related_subjects(subject, PREQUEL_RELATION_TYPES, context.relation_index).filter(
    (prequel) => prequel.entry.popularity >= subject.entry.popularity,
  );
  return main_prequels.length > 0 && !main_prequels.some(is_seen);
}

export function is_next_sequel(subject: media_filter_subject, context: relation_context): boolean {
  return (
    !has_user_status(subject, CLOSED_USER_STATUSES) &&
    list_related_subjects(subject, PREQUEL_RELATION_TYPES, context.relation_index).some((prequel) => has_user_status(prequel, SEEN_THROUGH_USER_STATUSES))
  );
}

function is_released_anime(entry: media_entry_record): boolean {
  const is_anime_format = entry.format !== null && ANIME_ADAPTATION_FORMATS.includes(entry.format);
  return is_anime_format && entry.release_status !== null && ADAPTATION_RELEASE_STATUSES.includes(entry.release_status);
}

export function has_anime_adaptation(subject: media_filter_subject, context: relation_context): boolean {
  return (
    subject.entry.type === MEDIA_TYPE.manga &&
    list_related_subjects(subject, ADAPTATION_RELATION_TYPES, context.relation_index).some((related) => is_released_anime(related.entry))
  );
}

function count_released_episodes(entry: media_entry_record, relation_index: media_relation_index): number {
  if (entry.release_status === MEDIA_RELEASE_STATUS.finished) {
    return entry.episodes ?? 0;
  }
  return Math.max(entry.previous_aired_episode ?? 0, relation_index.released_episodes_by_media_id.get(entry.media_id) ?? 0);
}

/** Manga has no released count before it is finished. Volumes count when the user tracks only volumes or the chapters are unknown. */
function has_unread_manga(entry: media_entry_record, chapters_read: number, volumes_read: number): boolean {
  if (entry.release_status !== MEDIA_RELEASE_STATUS.finished) {
    return false;
  }
  if (entry.chapters === null || (chapters_read === 0 && volumes_read > 0)) {
    return (entry.volumes ?? 0) > volumes_read;
  }
  return entry.chapters > chapters_read;
}

export function has_unseen_progress(subject: media_filter_subject, context: relation_context): boolean {
  const { entry, user_entry } = subject;
  if (user_entry?.list_status === USER_LIST_STATUSES.completed) {
    return false;
  }
  const progress = user_entry?.progress ?? 0;
  if (entry.type === MEDIA_TYPE.manga) {
    return has_unread_manga(entry, progress, user_entry?.progress_volumes ?? 0);
  }
  return count_released_episodes(entry, context.relation_index) > progress;
}
