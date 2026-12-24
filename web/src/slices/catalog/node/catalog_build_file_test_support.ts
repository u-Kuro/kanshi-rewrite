import * as valibot from 'valibot';
import { release_label_schema, release_number_schema } from '../../../kernel';
import { limited_both_type_answers, scripted_request_options } from '../browser/local_catalog_build_test_support';
import { answers_in_order } from '../core/media_page_fetch_test_support';
import { build_catalog_file } from './catalog_build_file';
import { make_temporary_directory, remove_temporary_directory } from '../../../../../tools/test/temporary_directory_test_support.mjs';

const LAST_MEDIA_ID = 5;

/** Builds a small catalog file in the directory from scripted AniList answers. */
export function build_test_catalog(output_directory: string, answers: Parameters<typeof answers_in_order>[0] = limited_both_type_answers) {
  return build_catalog_file({
    ...scripted_request_options(answers_in_order(answers)),
    output_directory,
    last_media_id: LAST_MEDIA_ID,
    release_label: valibot.parse(release_label_schema, '2026.12.23.06.00'),
    written_by_release_number: valibot.parse(release_number_schema, 1),
  });
}

export function make_test_directory(): Promise<string> {
  return make_temporary_directory('catalog-');
}

export const remove_test_directory = remove_temporary_directory;
