import { Show } from 'solid-js';
import { resolve_label } from '../../../kernel';
import type { label_key } from '../../../kernel';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import type { update_controller_state } from '../core/update_controller';
import type { update_run_result } from '../core/update_run';
import { UPDATE_RUN_RESULT_KINDS } from '../core/update_run_constants';

export interface update_status_line_props {
  readonly state: update_controller_state;
  readonly on_update_now: () => void;
  readonly on_cancel: () => void;
}

const NO_STATUS_TEXT = '';

/** Only an end the person cannot see otherwise is worth a line: a completed or cancelled run needs none. */
const RESULT_LABELS: Partial<Record<update_run_result['result_kind'], label_key>> = {
  [UPDATE_RUN_RESULT_KINDS.failed]: 'update_failed',
  [UPDATE_RUN_RESULT_KINDS.already_running]: 'update_already_running',
};

function resolve_line_text({ is_running, status_text, last_result }: update_controller_state): string {
  if (is_running) {
    return status_text ?? NO_STATUS_TEXT;
  }
  const result_label = last_result === undefined ? undefined : RESULT_LABELS[last_result.result_kind];
  return result_label === undefined ? NO_STATUS_TEXT : resolve_label(result_label);
}

export function UpdateStatusLine(props: update_status_line_props) {
  return (
    <>
      <span role="status">{resolve_line_text(props.state)}</span>
      <Show
        when={props.state.is_running}
        fallback={
          <LabelledButton
            label="update_now"
            on_press={() => {
              props.on_update_now();
            }}
          />
        }
      >
        <LabelledButton
          label="cancel_action"
          on_press={() => {
            props.on_cancel();
          }}
        />
      </Show>
    </>
  );
}
