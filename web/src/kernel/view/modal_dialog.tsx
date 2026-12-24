import type { JSX } from '@solidjs/web';
import { onSettled } from 'solid-js';
import { LabelledButton } from './labelled_button';
import { MODAL_DIALOG_CLASS_NAMES } from './modal_dialog_constants';
import './modal_dialog.scss';

export interface modal_dialog_props {
  readonly class_name: string;
  readonly on_close: () => void;
  readonly on_opened?: () => void;
  readonly children: JSX.Element;
}

/**
 * A native modal dialog with its Close button, so a close request (Esc, Android back) closes it with no key listener of
 * ours. The button stays needed because a close request inside an embedded player never reaches the app.
 */
export function ModalDialog(props: modal_dialog_props) {
  let dialog_element: HTMLDialogElement | undefined;
  onSettled(() => {
    dialog_element?.showModal();
    props.on_opened?.();
  });
  return (
    <dialog ref={dialog_element} class={props.class_name} onClose={() => props.on_close()}>
      <div class={MODAL_DIALOG_CLASS_NAMES.close}>
        <LabelledButton label="close_action" on_press={() => dialog_element?.close()} />
      </div>
      {props.children}
    </dialog>
  );
}
