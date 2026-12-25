// The names a filter reads from an entry. Main Studios are the main studios of a title; Credited Studios are the others.
import type { media_entry_record } from '../../catalog';

export function list_tag_names(entry: media_entry_record): readonly string[] {
  return entry.tags.map((tag) => tag.name);
}

function studio_names_reader(is_main: boolean): (entry: media_entry_record) => readonly string[] {
  return (entry) => entry.studios.filter((studio) => studio.is_main === is_main).map((studio) => studio.name);
}

export const list_main_studio_names = studio_names_reader(true);
export const list_credited_studio_names = studio_names_reader(false);
