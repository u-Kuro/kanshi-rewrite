import { createSignal, Show } from 'solid-js';
import { ModalDialog } from '../kernel/view/modal_dialog';
import { LabelledButton } from '../kernel/view/labelled_button';
import { set_category_media_filters } from '../slices/categories';
import { list_set_filter_values, MediaFilterPanel, type media_filter_record, type media_filter_subject } from '../slices/media_list';
import { FILTER_DIALOG_CLASS_NAME } from './home_constants';

export interface category_filter_control_props {
  readonly database: IDBDatabase;
  readonly category_id: string;
  readonly filters: media_filter_record;
  /** The library, which gives the values some filters offer. */
  readonly subjects: readonly media_filter_subject[];
  readonly on_saved: () => void;
}

/** The Filters button of the picked category and the panel it opens. Apply saves once and closes; closing discards. */
export function CategoryFilterControl(props: category_filter_control_props) {
  const [is_open, set_is_open] = createSignal(false);
  async function save_filters(chosen_filters: media_filter_record): Promise<void> {
    await set_category_media_filters(props.database, props.category_id, chosen_filters);
    set_is_open(false);
    props.on_saved();
  }
  return (
    <>
      <LabelledButton label="category_filters" on_press={() => set_is_open(true)} />
      <Show when={is_open()}>
        <ModalDialog class_name={FILTER_DIALOG_CLASS_NAME} on_close={() => set_is_open(false)}>
          <MediaFilterPanel filters={props.filters} value_options={(field_name) => list_set_filter_values(field_name, props.subjects)} on_apply={(chosen_filters) => void save_filters(chosen_filters)} />
        </ModalDialog>
      </Show>
    </>
  );
}
