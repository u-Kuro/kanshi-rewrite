import { readFileSync } from 'node:fs';
import { replace_file_atomically } from '../../../../../tools/release/replace_file_atomically.mjs';
import { LINE_FEED, UTF8_LABEL } from '../../../kernel';
import { JSON_INDENT_SPACES } from './drift_cli_constants';

export const read_text = (file_path: string) => readFileSync(file_path, UTF8_LABEL);
export const read_json = (file_path: string): unknown => JSON.parse(read_text(file_path));
export const write_json = (file_path: string, value: unknown) => {
  replace_file_atomically(file_path, `${JSON.stringify(value, null, JSON_INDENT_SPACES)}${LINE_FEED}`);
};
