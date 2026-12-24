import { flush } from 'solid-js';
import { expect, test } from 'vitest';
import { resolve_label } from '../kernel';
import { has_readable_catalog } from '../slices/catalog';
import { create_test_startup } from './catalog_startup_test_support';
import { open_home_database } from './home_test_support';

test('without a connection the person is told and nothing is stored', async () => {
  const database = await open_home_database();
  const { services, startup } = create_test_startup(database, () => Promise.reject(new TypeError('no network')));
  expect(await startup.start()).toBe(false);
  flush();
  expect(services.notice_board.shown_notices()[0]?.message).toBe(resolve_label('catalog_unavailable'));
  expect(await has_readable_catalog(database)).toBe(false);
});
