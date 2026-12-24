import { parseArgs } from 'node:util';
import * as valibot from 'valibot';
import { TEXT_OPTION } from './catalog_build_constants';

export const path_schema = valibot.pipe(valibot.string(), valibot.nonEmpty());

/** The --name value arguments of a command line tool: one text option per schema entry, anything else is refused. */
export function parse_cli_arguments<entries_type extends valibot.ObjectEntries>(schema_entries: entries_type, usage_message: string) {
  const options = Object.fromEntries(Object.keys(schema_entries).map((option_name) => [option_name, TEXT_OPTION]));
  return valibot.parse(valibot.strictObject(schema_entries, usage_message), parseArgs({ options }).values);
}
