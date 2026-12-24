import { read_query_document, type query_document } from '../../../kernel';
import highest_media_id_document_text from '../../../../../contracts/anilist/highest_media_id.graphql?raw';
import latest_change_document_text from '../../../../../contracts/anilist/latest_change.graphql?raw';
import media_page_document_text from '../../../../../contracts/anilist/media_page.graphql?raw';
import { CURRENT_NAMES_ONLY_VARIANT_LABELS, MEDIA_PAGE_VARIANT_LABELS } from './media_page_query_constants';

/** The media page query: its revision number and the ladder of current names, previous names and essential variants. */
export type media_page_query = query_document;

/** Splits one contracts/anilist .graphql document into the ladder the request pipeline tries in order. A malformed document throws: the committed file is tested. */
export function build_media_page_query(document_text: string): media_page_query {
  return read_query_document(document_text, MEDIA_PAGE_VARIANT_LABELS);
}

export const MEDIA_PAGE_QUERY: media_page_query = build_media_page_query(media_page_document_text);

/** Asks for the highest id of one media type, which bounds the id windows of the page fetch. */
export const HIGHEST_MEDIA_ID_QUERY: query_document = read_query_document(highest_media_id_document_text, CURRENT_NAMES_ONLY_VARIANT_LABELS);

/** Asks for the newest change among all media, the sync mark of a build or an update. */
export const LATEST_CHANGE_QUERY: query_document = read_query_document(latest_change_document_text, CURRENT_NAMES_ONLY_VARIANT_LABELS);
