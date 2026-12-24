import { expect, test, vi } from 'vitest';
import { resolve_label } from '../kernel';
import { install_dialog_stand_in } from '../kernel/view/dialog_test_support';
import { mount_view, press_labelled_button } from '../kernel/view/mounted_view_test_support';
import { ensure_category_list } from '../slices/categories';
import { DEFAULT_CATEGORY_ID } from './home_constants';
import { HomeMenu } from './home_menu';
import { open_home_database } from './home_test_support';

test('settings from the menu downloads a backup that Restore Backup reads back', async () => {
  install_dialog_stand_in();
  const downloaded_files: Blob[] = [];
  const create_address = vi.spyOn(URL, 'createObjectURL').mockImplementation((offered_file) => {
    downloaded_files.push(offered_file as Blob);
    return 'blob:backup_under_test';
  });
  const follow_link = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  const open_chooser = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function choose_downloaded(this: HTMLInputElement) {
    Object.defineProperty(this, 'files', { value: downloaded_files });
    this.dispatchEvent(new Event('change'));
  });
  const database = await open_home_database();
  // The home screen makes this category at startup, and a backup without one is refused.
  await ensure_category_list({ database, category_id: DEFAULT_CATEGORY_ID, name: resolve_label('default_category_name') });
  const report_change = vi.fn();
  const { container_element, dispose } = mount_view(() => <HomeMenu database={database} on_change={report_change} />);
  try {
    press_labelled_button(container_element, 'settings');
    press_labelled_button(container_element, 'back_up_data');
    await vi.waitFor(() => expect(downloaded_files).toHaveLength(1));
    press_labelled_button(container_element, 'restore_backup');
    await vi.waitFor(() => expect(report_change).toHaveBeenCalled());
    expect(container_element.querySelector('[role="alert"]')?.textContent ?? null).toBeNull();
  } finally {
    dispose();
    create_address.mockRestore();
    follow_link.mockRestore();
    open_chooser.mockRestore();
  }
});
