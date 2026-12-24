import { createSignal, Show } from 'solid-js';
import { create_notice_dispatcher, type notice } from '../kernel';
import { LabelledButton } from '../kernel/view/labelled_button';

function without_cause(shown_notices: readonly notice[], cause: string): readonly notice[] {
  return shown_notices.filter((shown_notice) => shown_notice.cause !== cause);
}

/** The one place a notice becomes visible: a line the user closes, never a blocking popup (U4, U23). */
export function create_notice_board() {
  const [shown_notices, set_shown_notices] = createSignal<readonly notice[]>([]);
  const notices = create_notice_dispatcher({
    present_notice: (presented) => set_shown_notices((shown) => [...without_cause(shown, presented.cause), presented]),
    is_cause_relevant_to_user: () => true,
  });
  function close_notice(cause: string): void {
    notices.dismiss_cause(cause);
    set_shown_notices((shown) => without_cause(shown, cause));
  }
  return { notices, shown_notices, close_notice };
}

export type notice_board = ReturnType<typeof create_notice_board>;

/** One notice at a time; the next one follows when the user closes it. */
export function NoticeArea(props: { readonly board: notice_board }) {
  return (
    <Show when={props.board.shown_notices()[0]}>
      {(shown_notice) => (
        <div class="app_notice" role="status">
          <p>{shown_notice().message}</p>
          <LabelledButton label="close_action" on_press={() => props.board.close_notice(shown_notice().cause)} />
        </div>
      )}
    </Show>
  );
}
