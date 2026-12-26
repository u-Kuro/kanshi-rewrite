import { describe, expect, test } from 'vitest';
import { CONDITION_KIND_SWITCH, MEDIA_FORMAT, MEDIA_RELATION_TYPE, MEDIA_RELEASE_STATUS, MEDIA_TYPE, SWITCH_STATE_NO, SWITCH_STATE_YES } from '../../../kernel';
import { USER_LIST_STATUSES, type user_list_entry_record } from '../../user_list';
import type { media_entry_record } from '../../catalog';
import { create_media_filter_context } from './media_filter_context';
import { does_subject_pass_facet_conditions } from './media_filter_facet_pass';
import type { media_filter_subject } from './media_filter_subject';
import type { media_filter_record } from './media_filter_record';
import { filters_with, list_media_ids_of, make_subject, REFERENCE_CLOCK_YEAR } from './media_filter_subject_test_support';

const NOW_MS = 1_000_000_000;
const AIRED_AT = 900_000;
const AIRS_SOON_AT = 1_100_000;
const AIRS_LATER_AT = 1_200_000;

type status = user_list_entry_record['list_status'];
type relation_type = media_entry_record['relations'][number]['relation_type'];
type list_progress = Partial<Omit<user_list_entry_record, 'media_id' | 'list_status'>>;

/** Ids of the fixture media, named after what each one shows. The last one is related to but not in the library. */
const MEDIA_ID = {
  watched_series: 1,
  sequel_of_watched: 2,
  sequel_of_unlisted: 3,
  sequel_of_planned: 4,
  planned_series: 5,
  sequel_of_extra: 6,
  minor_extra: 7,
  dropped_sequel: 8,
  adapted_manga: 10,
  manga_with_alternative: 11,
  music_video: 12,
  manga_of_cancelled_anime: 13,
  cancelled_anime: 14,
  volume_read_manga: 15,
  chapter_read_manga: 16,
  behind_aired_row: 20,
  caught_up_before_next: 21,
  behind_next_row: 22,
  caught_up_on_hiatus: 23,
  completed_without_progress: 24,
  not_in_library: 999,
} as const;

function related(relation_type: relation_type, ...media_ids: readonly number[]): media_entry_record['relations'] {
  return media_ids.map((related_media_id) => ({ relation_type, related_media_id }));
}

function media(media_id: number, overrides: Partial<media_entry_record>): media_filter_subject {
  return make_subject({ media_id, ...overrides });
}

function listed(subject: media_filter_subject, list_status: status, progress: list_progress = {}): media_filter_subject {
  return { ...subject, user_entry: { media_id: subject.entry.media_id, list_status, score: 0, progress: 0, progress_volumes: 0, ...progress } };
}

const { prequel, adaptation, alternative } = MEDIA_RELATION_TYPE;
const { finished, releasing, cancelled, hiatus } = MEDIA_RELEASE_STATUS;
const { completed, planning, dropped, current } = USER_LIST_STATUSES;
const manga = MEDIA_TYPE.manga;
const FINISHED_SEASON = { release_status: finished, episodes: 12 } as const;
const FINISHED_MANGA = { type: manga, release_status: finished } as const;
const LONG_FINISHED_MANGA = { ...FINISHED_MANGA, chapters: 100, volumes: 10 } as const;

function followed_airing(media_id: number, episodes_seen: { readonly progress: number }): media_filter_subject {
  return listed(media(media_id, { release_status: releasing }), current, episodes_seen);
}

const SUBJECTS: readonly media_filter_subject[] = [
  listed(media(MEDIA_ID.watched_series, { popularity: 100, ...FINISHED_SEASON }), completed, { progress: 12 }),
  media(MEDIA_ID.sequel_of_watched, { popularity: 80, format: MEDIA_FORMAT.television, relations: related(prequel, MEDIA_ID.watched_series), ...FINISHED_SEASON }),
  media(MEDIA_ID.sequel_of_unlisted, { popularity: 60, relations: related(prequel, MEDIA_ID.sequel_of_watched) }),
  media(MEDIA_ID.sequel_of_planned, { popularity: 50, relations: related(prequel, MEDIA_ID.planned_series) }),
  listed(media(MEDIA_ID.planned_series, { popularity: 90, release_status: releasing, previous_aired_episode: 3 }), planning),
  media(MEDIA_ID.sequel_of_extra, { popularity: 40, relations: related(prequel, MEDIA_ID.minor_extra, MEDIA_ID.not_in_library) }),
  media(MEDIA_ID.minor_extra, { popularity: 5 }),
  listed(media(MEDIA_ID.dropped_sequel, { popularity: 20, relations: related(prequel, MEDIA_ID.watched_series) }), dropped),
  listed(media(MEDIA_ID.adapted_manga, { ...FINISHED_MANGA, chapters: 50, relations: related(adaptation, MEDIA_ID.sequel_of_watched) }), current, { progress: 50 }),
  media(MEDIA_ID.manga_with_alternative, { type: manga, release_status: releasing, chapters: 50, relations: related(alternative, MEDIA_ID.music_video) }),
  media(MEDIA_ID.music_video, { format: MEDIA_FORMAT.music, release_status: finished, episodes: 1 }),
  media(MEDIA_ID.manga_of_cancelled_anime, { ...FINISHED_MANGA, volumes: 3, relations: related(adaptation, MEDIA_ID.cancelled_anime) }),
  media(MEDIA_ID.cancelled_anime, { format: MEDIA_FORMAT.television, release_status: cancelled }),
  listed(media(MEDIA_ID.volume_read_manga, LONG_FINISHED_MANGA), current, { progress_volumes: 10 }),
  listed(media(MEDIA_ID.chapter_read_manga, LONG_FINISHED_MANGA), current, { progress: 40 }),
  followed_airing(MEDIA_ID.behind_aired_row, { progress: 4 }),
  followed_airing(MEDIA_ID.caught_up_before_next, { progress: 5 }),
  followed_airing(MEDIA_ID.behind_next_row, { progress: 4 }),
  listed(media(MEDIA_ID.caught_up_on_hiatus, { release_status: hiatus, previous_aired_episode: 8 }), current, { progress: 8 }),
  listed(media(MEDIA_ID.completed_without_progress, FINISHED_SEASON), completed),
];

const CONTEXT = create_media_filter_context({ year: REFERENCE_CLOCK_YEAR, month: 1 }, [], {
  subjects: SUBJECTS,
  airing_rows: [
    { media_id: MEDIA_ID.behind_aired_row, episode: 5, airing_at_seconds: AIRED_AT },
    { media_id: MEDIA_ID.caught_up_before_next, episode: 6, airing_at_seconds: AIRS_SOON_AT },
    { media_id: MEDIA_ID.behind_next_row, episode: 7, airing_at_seconds: AIRS_LATER_AT },
    { media_id: MEDIA_ID.behind_next_row, episode: 6, airing_at_seconds: AIRS_SOON_AT },
  ],
  now_ms: NOW_MS,
});

function list_ids_with(changes: Partial<media_filter_record>): readonly number[] {
  return list_media_ids_of(SUBJECTS.filter((subject) => does_subject_pass_facet_conditions(filters_with(changes), subject, CONTEXT, true)));
}

const SWITCH_ON = { condition_kind: CONDITION_KIND_SWITCH, state: SWITCH_STATE_YES } as const;
const SWITCH_OFF = { condition_kind: CONDITION_KIND_SWITCH, state: SWITCH_STATE_NO } as const;

describe('relation switches', () => {
  test('an unseen prequel is a prequel at least as popular that is not on the list or only planned', () => {
    expect(list_ids_with({ unseen_prequel: SWITCH_ON })).toEqual([MEDIA_ID.sequel_of_unlisted, MEDIA_ID.sequel_of_planned]);
  });

  test('the next sequel follows a finished prequel and is not itself closed', () => {
    expect(list_ids_with({ next_sequel: SWITCH_ON })).toEqual([MEDIA_ID.sequel_of_watched]);
  });

  test('only manga with a real anime that is finished, airing or announced counts as adapted', () => {
    expect(list_ids_with({ anime_adapted: SWITCH_ON })).toEqual([MEDIA_ID.adapted_manga]);
    expect(list_ids_with({ anime_adapted: SWITCH_OFF })).toHaveLength(SUBJECTS.length - 1);
  });

  test('unseen progress counts released episodes, chapters or volumes above the progress', () => {
    expect(list_ids_with({ unseen_progress: SWITCH_ON })).toEqual([
      MEDIA_ID.sequel_of_watched,
      MEDIA_ID.planned_series,
      MEDIA_ID.music_video,
      MEDIA_ID.manga_of_cancelled_anime,
      MEDIA_ID.chapter_read_manga,
      MEDIA_ID.behind_aired_row,
      MEDIA_ID.behind_next_row,
    ]);
  });
});
