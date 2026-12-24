// The validate gate before publishing: pnpm catalog:validate --file <path> [--previous-file <path>]
import { existsSync } from 'node:fs';
import * as valibot from 'valibot';
import { FILE_OPTION, PREVIOUS_FILE_OPTION, VALIDATE_USAGE_MESSAGE } from './catalog_build_constants';
import { parse_cli_arguments, path_schema } from './catalog_cli_arguments';
import { validate_catalog_file } from './catalog_validate_file';

const { [FILE_OPTION]: file_path, [PREVIOUS_FILE_OPTION]: previous_file_path } = parse_cli_arguments(
  { [FILE_OPTION]: path_schema, [PREVIOUS_FILE_OPTION]: valibot.optional(path_schema) },
  VALIDATE_USAGE_MESSAGE,
);
// The fetch step writes no file when nothing is published yet.
await validate_catalog_file({
  file_path,
  ...(previous_file_path !== undefined && existsSync(previous_file_path) ? { previous_file_path } : {}),
});
console.log('valid');
