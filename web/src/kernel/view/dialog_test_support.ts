/**
 * jsdom has no dialog methods and no scrolling. This stands in for the part the app uses: showModal opens, close closes
 * and fires close, and scrollIntoView does nothing.
 */
export function install_dialog_stand_in(): void {
  Element.prototype.scrollIntoView = function scroll_into_view_stand_in(): void {};
  HTMLDialogElement.prototype.showModal = function show_modal_stand_in(this: HTMLDialogElement): void {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close_stand_in(this: HTMLDialogElement): void {
    if (this.open) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    }
  };
}
