import { createMemo } from 'solid-js';
import { REFRESH_PRIORITY, type entry_refresh_scheduler, type refresh_priority } from '../kernel';
import type { category_record } from '../slices/categories';
import type { list_entry_change } from '../slices/list_editing';
import {
  create_category_visibility_actions,
  create_hidden_media_view,
  create_media_card_model,
  create_media_details_model,
  find_youtube_url,
  index_subjects_by_media_id,
  type category_visibility_actions,
  type entry_view_listener,
  type media_card_model,
  type media_details_model,
  type media_footer_facts,
} from '../slices/media_list';
import type { home_data } from './home_types';
import type { save_list_change } from './list_saving';
import { create_title_affinity_source } from './title_affinity_source';

type listed_subject = home_data['library']['subjects'][number];

export interface media_entry_source_inputs {
  readonly database: IDBDatabase;
  readonly read_data: () => home_data;
  readonly read_category: () => category_record;
  readonly save_list_change: save_list_change;
  readonly refresh_scheduler: Pick<entry_refresh_scheduler, 'request_refresh' | 'withdraw_visible' | 'report_scroll_movement'>;
  /** Told after each write, so that the owner reads the database again. */
  readonly on_change: () => void;
}

/** What a list of entries needs to show and change one entry, in the category the home list shows. */
export function create_media_entry_sources(inputs: media_entry_source_inputs) {
  const hidden_view = createMemo(() => create_hidden_media_view(inputs.read_category().hidden_media_mode, inputs.read_category().hidden_media_ids));
  const subjects_by_media_id = createMemo(() => index_subjects_by_media_id(inputs.read_data().library.subjects));

  function describe_subject<described_value>(media_id: number, describe: (subject: listed_subject) => described_value): described_value | undefined {
    const subject = subjects_by_media_id().get(media_id);
    return subject === undefined ? undefined : describe(subject);
  }
  function find_stored_details(media_id: number) {
    return inputs.read_data().library.details_by_media_id.get(media_id) ?? null;
  }
  function find_details(media_id: number): media_details_model | undefined {
    return describe_subject(media_id, (subject) => create_media_details_model(subject, hidden_view(), find_stored_details(media_id)));
  }
  function find_footer_facts(media_id: number): media_footer_facts {
    const subject = subjects_by_media_id().get(media_id);
    return {
      youtube_url: subject === undefined ? null : find_youtube_url(subject.entry, find_stored_details(media_id)),
      stored_entry: subject?.user_entry ?? null,
      affinities: create_title_affinity_source(inputs.database, inputs.read_data().library.rankings, media_id),
    };
  }
  function find_card(media_id: number): media_card_model | undefined {
    return describe_subject(media_id, (subject) => create_media_card_model(subject, hidden_view()));
  }
  function find_title(media_id: number): string | undefined {
    return find_card(media_id)?.shown_title ?? undefined;
  }
  async function change_visibility(change: (actions: category_visibility_actions) => Promise<category_record>): Promise<void> {
    await change(create_category_visibility_actions(inputs.database, inputs.read_category().category_id));
    inputs.on_change();
  }
  function create_visibility_handler(action_name: 'hide_media' | 'show_media') {
    return (media_id: number) => void change_visibility((actions) => actions[action_name](media_id));
  }

  function create_refresh_request(priority: refresh_priority) {
    return (media_id: number): void => {
      inputs.refresh_scheduler.request_refresh(media_id, priority);
    };
  }
  const view_listener: entry_view_listener = {
    entry_opened: create_refresh_request(REFRESH_PRIORITY.opened),
    item_entered_view: create_refresh_request(REFRESH_PRIORITY.visible),
    item_left_view: (media_id) => {
      inputs.refresh_scheduler.withdraw_visible(media_id);
    },
    view_scrolled: () => {
      inputs.refresh_scheduler.report_scroll_movement();
    },
  };

  return {
    hidden_view,
    find_details,
    find_footer_facts,
    find_card,
    find_title,
    view_listener,
    on_hide: create_visibility_handler('hide_media'),
    on_show: create_visibility_handler('show_media'),
    on_save: (change: list_entry_change) => inputs.save_list_change(change, { find_title, on_list_change: () => {
      inputs.on_change();
    } }),
  };
}
