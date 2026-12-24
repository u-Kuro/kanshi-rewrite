import { resolve_label } from '../../../kernel';
import { CATEGORY_LIST_CLASS_NAMES } from './category_list_constants';

export interface category_name_input_props {
  readonly value: string;
  readonly on_value_change: (new_value: string) => void;
}

export function CategoryNameInput(props: category_name_input_props) {
  return (
    <input
      type="text"
      class={CATEGORY_LIST_CLASS_NAMES.name_input}
      aria-label={resolve_label('category_name')}
      value={props.value}
      onInput={(input_event) => {
        props.on_value_change(input_event.currentTarget.value);
      }}
    />
  );
}
