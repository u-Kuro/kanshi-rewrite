import { flush } from 'solid-js';
import { expect, test, vi } from 'vitest';
import { mount_view, query_labelled_button } from '../kernel/view/mounted_view_test_support';
import { AppShell } from './app_shell';
import { create_home_services } from './home_services';
import { open_home_database } from './home_test_support';

test('the account corner offers Sign In once the database is open', async () => {
  const services = create_home_services(await open_home_database());
  const registered_services = { ...services, account: { ...services.account, client_id: 'registered client' } };
  const { container_element, dispose } = mount_view(() => <AppShell home_services={Promise.resolve(registered_services)} />);
  try {
    await vi.waitFor(() => {
      flush();
      expect(query_labelled_button(container_element, 'sign_in')).toBeTruthy();
    });
  } finally {
    dispose();
  }
});
