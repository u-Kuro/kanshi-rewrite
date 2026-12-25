import type { entry_refresh_scheduler } from '../kernel';
import type { category_record } from '../slices/categories';
import type { custom_dislike_record } from '../slices/custom_dislikes';
import type { media_library, relation_airing_row } from '../slices/media_list';
import type { trailer_services } from '../slices/trailers';
import type { refresh_airing_window } from './airing_refreshing';
import type { entry_refreshing } from './entry_refreshing';
import type { save_list_change } from './list_saving';

export interface home_screen_props {
  readonly database: IDBDatabase;
  readonly trailer_services: trailer_services;
  /** The local date decides the current season; only the caller reads a clock. */
  readonly read_now: () => Date;
  readonly save_list_change: save_list_change;
  /** Screens ask here for the newest data of an entry. */
  readonly refresh_scheduler: entry_refresh_scheduler;
  /** Fetches the coming episodes again when the stored ones are old. */
  readonly refresh_airing_window: refresh_airing_window;
}

export interface watching_home_screen_props extends home_screen_props {
  /** Calls the listener after stored data changed under the open screen; the returned function ends the watch. */
  readonly watch_data_changes: (listener: () => void) => () => void;
  /** Calls the listener with what a quiet refresh stored; the returned function ends the watch. */
  readonly watch_refreshed_entries: entry_refreshing['watch_refreshed_entries'];
}

export interface home_data {
  readonly categories: readonly category_record[];
  readonly library: media_library;
  readonly custom_dislikes: readonly custom_dislike_record[];
  readonly airing_rows: readonly relation_airing_row[];
}

/** What the home list shows, for a screen that acts on the same entries. */
export interface home_selection extends Pick<home_screen_props, 'trailer_services' | 'read_now' | 'save_list_change' | 'refresh_scheduler' | 'refresh_airing_window'> {
  readonly home_contents: home_data;
  readonly chosen_category_id: string;
}

export interface menu_screen_props {
  readonly database: IDBDatabase;
  /** Told after a write that changes what the home list shows. */
  readonly on_change: () => void;
  /** Missing until the home list is read; the released and schedules screen waits for it. */
  readonly shown_home?: home_selection | undefined;
}
