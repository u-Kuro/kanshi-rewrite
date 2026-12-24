import type { anilist_transport, transport_request } from '../../../kernel';
import { ANILIST_ID_FIELD, RAW_MEDIA_FIELD } from '../core/media_object_adapter_constants';
import { MEDIA_PAGE_QUERY_VARIABLE, MEDIA_SORT } from '../core/media_page_fetch_constants';
import { data_answer, highest_id_answer, latest_change_answer, read_sent_body } from '../core/media_page_fetch_test_support';
import { raw_data_of_page, raw_mixed_media_with_id } from '../core/media_page_fixtures_test_support';

const TEMPLATE_MEDIA_ID = 1;

export interface fake_media {
  readonly media_id: number;
  readonly media_type: string;
  readonly updated_at: number;
  readonly episodes: number;
}

function raw_media_of({ media_id, media_type, updated_at, episodes }: fake_media) {
  return {
    ...(raw_mixed_media_with_id(TEMPLATE_MEDIA_ID) as object),
    [ANILIST_ID_FIELD]: media_id,
    type: media_type,
    [RAW_MEDIA_FIELD.updated_at]: updated_at,
    episodes,
  };
}

function number_set(listed: unknown): ReadonlySet<number> | undefined {
  return Array.isArray(listed) ? new Set(listed as number[]) : undefined;
}

/** Answers the three catalog questions from the listed media, as AniList would. */
function answer_question(media_list: readonly fake_media[], variables: Record<string, unknown>) {
  const media_type = variables[MEDIA_PAGE_QUERY_VARIABLE.media_type];
  if (media_type === undefined) {
    return latest_change_answer(media_list.reduce((latest, media) => Math.max(latest, media.updated_at), 0));
  }
  const of_type = media_list.filter((media) => media.media_type === media_type);
  const page_size = variables[MEDIA_PAGE_QUERY_VARIABLE.per_page];
  if (page_size === undefined) {
    return highest_id_answer(of_type.reduce((highest, media) => Math.max(highest, media.media_id), 0));
  }
  const asked_ids = number_set(variables[MEDIA_PAGE_QUERY_VARIABLE.media_ids]);
  const excluded_ids = number_set(variables[MEDIA_PAGE_QUERY_VARIABLE.excluded_media_ids]);
  const is_latest_first = variables[MEDIA_PAGE_QUERY_VARIABLE.sort] === MEDIA_SORT.latest_change_first;
  const matching = of_type
    .filter((media) => asked_ids?.has(media.media_id) !== false && excluded_ids?.has(media.media_id) !== true)
    .sort((first, second) => (is_latest_first ? second.updated_at - first.updated_at : first.media_id - second.media_id));
  const answered = matching.slice(0, Number(page_size));
  return data_answer(raw_data_of_page(matching.length > answered.length, answered.map(raw_media_of)));
}

export function create_fake_anilist(media_list: readonly fake_media[]) {
  const asked_media_ids: number[] = [];
  const transport: anilist_transport = (sent_request: transport_request) => {
    const { variables } = read_sent_body(sent_request);
    asked_media_ids.push(...(number_set(variables[MEDIA_PAGE_QUERY_VARIABLE.media_ids]) ?? []));
    return Promise.resolve(answer_question(media_list, variables));
  };
  return { transport, asked_media_ids };
}
