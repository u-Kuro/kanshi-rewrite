import { read_query_document, type query_document } from '../../../kernel';
import viewer_document_text from '../../../../../contracts/anilist/viewer.graphql?raw';
import { VIEWER_VARIANT_LABELS } from './viewer_query_constants';

/** Who a token belongs to. An answer also proves that the token works. */
export const VIEWER_QUERY: query_document = read_query_document(viewer_document_text, VIEWER_VARIANT_LABELS);
