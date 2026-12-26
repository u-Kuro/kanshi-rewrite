import { flush } from 'solid-js';
import * as valibot from 'valibot';
import { expect, test, vi } from 'vitest';
import { answered_of, scripted_pipeline_of } from '../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { CONTAINER_KIND_INITIAL_DATA, create_gzip_byte_stream, DEFAULT_SORT_DIRECTION, CONDITION_KIND_SET, MEDIA_FIELD_NAMES, REFRESH_OPENED_WINDOW_MILLISECONDS, resolve_label, SORT_KEY_POPULARITY, TRAILER_SITE } from '../kernel';
import { install_dialog_stand_in } from '../kernel/view/dialog_test_support';
import { install_presence_observer_stand_in } from '../kernel/view/view_presence_test_support';
import { mount_view, press_labelled_button, query_labelled_button } from '../kernel/view/mounted_view_test_support';
import { replace_airing_rows } from '../slices/airing';
import { create_airing_refreshing } from './airing_refreshing';
import { begin_catalog_import, INITIAL_DATA_RECORD_KINDS, CATALOG_STORE_KINDS, media_entry_details_record_schema, media_entry_record_schema } from '../slices/catalog';
import { ensure_category_list, read_category_list, set_category_media_filters, set_category_sort_choice } from '../slices/categories';
import { CUSTOM_DISLIKE_FIELDS, CUSTOM_DISLIKE_STRENGTH, read_custom_dislikes, save_custom_dislike } from '../slices/custom_dislikes';
import { create_default_media_filters, SHOWN_LIST_NON_DISLIKES } from '../slices/media_list';
import { AFFINITY_KINDS, replace_recommendations } from '../slices/recommendations';
import { create_test_startup, TEST_PAGE_ADDRESS } from './catalog_startup_test_support';
import { create_entry_refreshing } from './entry_refreshing';
import { DEFAULT_CATEGORY_ID } from './home_constants';
import { HomeScreen } from './home_screen';
import { create_home_services } from './home_services';
import { AIRING_ANSWER, BARE_SUMMARY, open_home_database } from './home_test_support';

const UNKNOWN_DATE = { year: null, month: null, day: null };
const TITLES = ['Sousou no Frieren', 'Vinland Saga'];
const TRAILER_ENTRY_ID = 1;
const SEEDED_TRAILER_ID = 'frieren_clip';
const SEEDED_GENRE = 'Fantasy';
const UNOWNED_GENRE = 'Unowned Genre';
/** A run that ranked two genres, of which the trailer entry has one. */
const SEEDED_RANKINGS = [
  {
    group_name: MEDIA_FIELD_NAMES.genres,
    entries: [SEEDED_GENRE, UNOWNED_GENRE].map((item_key) => ({ item_key, affinity_value: 1, kind: AFFINITY_KINDS.favorite, contributes: true })),
  },
];
const SEEDED_TITLE_ITEMS = [{ media_id: TRAILER_ENTRY_ID, groups: [{ group_name: MEDIA_FIELD_NAMES.genres, item_names: [SEEDED_GENRE] }] }];

function seeded_entry(title: string, position: number) {
  return valibot.parse(media_entry_record_schema, {
    media_id: position + 1,
    updated_at: 0,
    title: { romaji: title, english: null, native: null },
    type: 'ANIME',
    source: null,
    release_status: null,
    format: null,
    weighted_score: null,
    popularity: 0,
    favourites: 0,
    trending: 0,
    id_mal: null,
    is_licensed: null,
    country_of_origin: null,
    start_date: UNKNOWN_DATE,
    end_date: UNKNOWN_DATE,
    season: null,
    season_year: null,
    episodes: null,
    previous_aired_episode: null,
    chapters: null,
    volumes: null,
    genres: [SEEDED_GENRE],
    tags: [],
    studios: [],
    relations: [],
    cover_image: 'https://fixture.example/home_cover.jpg',
  });
}

async function open_seeded_database(): Promise<IDBDatabase> {
  const database = await open_home_database();
  const catalog_import = await begin_catalog_import(database);
  await catalog_import.write_batch(CATALOG_STORE_KINDS.entries, TITLES.map(seeded_entry).map((entry) => ({ media_id: entry.media_id, value: entry })));
  const trailer_details = valibot.parse(media_entry_details_record_schema, {
    media_id: TRAILER_ENTRY_ID,
    description: null,
    banner_image: null,
    trailer: { trailer_id: SEEDED_TRAILER_ID, site: TRAILER_SITE.youtube, thumbnail: null },
    duration: null,
  });
  await catalog_import.write_batch(CATALOG_STORE_KINDS.details, [{ media_id: trailer_details.media_id, value: trailer_details }]);
  await catalog_import.flip();
  return database;
}

/** The details popup watches which entry is in view, which jsdom cannot do. */
function install_observer_stand_in(): void {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
}

test('the home screen lists a seeded catalog under a first category and narrows it by search', async () => {
  const database = await open_seeded_database();
  const services = create_home_services(database);
  const { container_element, dispose } = mount_view(() => <HomeScreen {...services} />);
  const shown_text = () => Array.from(container_element.querySelectorAll('li'), (card_element) => card_element.textContent);
  try {
    await vi.waitFor(() => expect(shown_text()).toHaveLength(TITLES.length));
    const search_field = container_element.querySelector('input');
    if (search_field !== null) {
      search_field.value = 'vinland';
      search_field.dispatchEvent(new Event('input', { bubbles: true }));
      flush();
    }
    expect(shown_text()).toEqual([expect.stringContaining('Vinland Saga')]);
    const stored_categories = await read_category_list(database);
    expect(stored_categories.map((category) => category.name)).toEqual(['All']);
    const sort_key_select = container_element.querySelectorAll('select')[1];
    if (sort_key_select !== undefined) {
      sort_key_select.value = SORT_KEY_POPULARITY;
      sort_key_select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await vi.waitFor(async () => {
      const [sorted_category] = await read_category_list(database);
      expect(sorted_category?.sort_choice).toEqual({ sort_key: SORT_KEY_POPULARITY, sort_direction: DEFAULT_SORT_DIRECTION });
    });
  } finally {
    dispose();
  }
});

test('the details footer links to the trailer or a search, shows the title affinities and hides the entry', async () => {
  install_dialog_stand_in();
  // The trailer player waits until it is on screen, which never happens here.
  install_observer_stand_in();
  const database = await open_seeded_database();
  await replace_recommendations(database, BARE_SUMMARY, [], SEEDED_RANKINGS, SEEDED_TITLE_ITEMS);
  const { container_element, dispose } = mount_view(() => <HomeScreen {...create_home_services(database)} />);
  const find_cards = () => Array.from(container_element.querySelectorAll('li'));
  const press = (element: Element | null | undefined) => {
    element?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    flush();
  };
  const open_details_of = (title: string) => press(find_cards().find((card_element) => card_element.textContent.includes(title))?.querySelector('button'));
  const footer_link_urls = () => Array.from(container_element.querySelectorAll('dialog footer a'), (link_element) => link_element.getAttribute('href'));
  try {
    await vi.waitFor(() => expect(find_cards()).toHaveLength(TITLES.length));
    open_details_of('Vinland');
    expect(footer_link_urls()).toContainEqual(expect.stringMatching(/youtube\.com\/results\?search_query=.*Vinland/));
    press(container_element.querySelector('dialog button'));
    open_details_of('Frieren');
    expect(footer_link_urls()).toContain(`https://www.youtube.com/watch?v=${SEEDED_TRAILER_ID}`);
    // The first footer belongs to the trailer entry, which heads the list.
    press_labelled_button(container_element, 'item_affinities');
    const affinity_text = () => container_element.querySelector('dialog footer section')?.textContent;
    await vi.waitFor(() => expect(affinity_text()).toContain(SEEDED_GENRE));
    expect(affinity_text()).not.toContain(UNOWNED_GENRE);
    press(container_element.querySelector('dialog footer button'));
    await vi.waitFor(async () => {
      const [first_category] = await read_category_list(database);
      expect(first_category?.hidden_media_ids).toEqual([TRAILER_ENTRY_ID]);
    });
  } finally {
    dispose();
    vi.unstubAllGlobals();
  }
});

test('applying a filter of the category narrows the cards and keeps the filter', async () => {
  install_dialog_stand_in();
  const database = await open_seeded_database();
  const { container_element, dispose } = mount_view(() => <HomeScreen {...create_home_services(database)} />);
  const card_texts = () => Array.from(container_element.querySelectorAll('li'), (card_element) => card_element.textContent);
  try {
    await vi.waitFor(() => expect(card_texts()).toHaveLength(TITLES.length));
    for (const button_label of ['category_filters', 'feature_has_trailer', 'switch_yes', 'filter_apply'] as const) {
      press_labelled_button(container_element, button_label);
    }
    // Only the first seeded entry has a trailer.
    await vi.waitFor(() => expect(card_texts()).toEqual([expect.stringContaining('Frieren')]));
    const [first_category] = await read_category_list(database);
    expect(first_category?.media_filters?.has_trailer.state).toBe('yes');
  } finally {
    dispose();
  }
});

test('custom dislikes offer the catalog values, and removing one brings its titles back to the home list', async () => {
  install_dialog_stand_in();
  const database = await open_seeded_database();
  await ensure_category_list({ database, category_id: DEFAULT_CATEGORY_ID, name: resolve_label('default_category_name') });
  const marked_type = { condition_kind: CONDITION_KIND_SET, action: 'include', mode: 'any', values: ['ANIME'] } as const;
  await set_category_media_filters(database, DEFAULT_CATEGORY_ID, {
    ...create_default_media_filters(),
    shown_list: { ...marked_type, values: [SHOWN_LIST_NON_DISLIKES] },
  });
  await save_custom_dislike(database, { field_name: CUSTOM_DISLIKE_FIELDS.type, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: { ...marked_type, values: [...marked_type.values] } });
  const { container_element, dispose } = mount_view(() => <HomeScreen {...create_home_services(database)} />);
  const find_cards = () => container_element.querySelectorAll('li');
  try {
    await vi.waitFor(() => expect(container_element.querySelector('select')).not.toBeNull());
    expect(find_cards()).toHaveLength(0);
    press_labelled_button(container_element, 'custom_dislikes');
    await vi.waitFor(() => expect(query_labelled_button(container_element, 'remove_dislike')).toBeDefined());
    const field_select = container_element.querySelector<HTMLSelectElement>('dialog select');
    if (field_select !== null) {
      field_select.value = CUSTOM_DISLIKE_FIELDS.genres;
      field_select.dispatchEvent(new Event('change', { bubbles: true }));
      flush();
    }
    await vi.waitFor(() => expect(container_element.querySelector('dialog fieldset')?.textContent).toContain(SEEDED_GENRE));
    press_labelled_button(container_element, 'remove_dislike');
    await vi.waitFor(async () => expect(await read_custom_dislikes(database)).toEqual([]));
    press_labelled_button(container_element, 'close_action');
    await vi.waitFor(() => expect(find_cards()).toHaveLength(TITLES.length));
  } finally {
    dispose();
  }
});

test('the menu opens the released episodes, and an entry hidden there leaves the chosen category', async () => {
  install_dialog_stand_in();
  install_observer_stand_in();
  const database = await open_seeded_database();
  const released_episode = { schedule_id: 1, media_id: TRAILER_ENTRY_ID, episode: 5, airing_at_seconds: 100 };
  await replace_airing_rows(database, { schedule_records: [released_episode], scope: {}, fetched_at_ms: Date.now() });
  const { container_element, dispose } = mount_view(() => <HomeScreen {...create_home_services(database)} />);
  const find_episodes = () => Array.from(container_element.querySelectorAll('dialog li button'));
  const fire = (element: Element | null | undefined, event_name: string) => {
    element?.dispatchEvent(new MouseEvent(event_name, { bubbles: true, cancelable: true }));
    flush();
  };
  try {
    await vi.waitFor(() => expect(container_element.querySelectorAll('li')).toHaveLength(TITLES.length));
    press_labelled_button(container_element, 'released_and_schedules_view');
    await vi.waitFor(() => expect(find_episodes().map((episode_button) => episode_button.textContent)).toEqual([expect.stringContaining('Frieren')]));
    fire(find_episodes()[0], 'contextmenu');
    press_labelled_button(container_element, 'information');
    fire(container_element.querySelector('dialog footer button'), 'click');
    await vi.waitFor(async () => {
      const [first_category] = await read_category_list(database);
      expect(first_category?.hidden_media_ids).toEqual([TRAILER_ENTRY_ID]);
    });
  } finally {
    dispose();
    vi.unstubAllGlobals();
  }
});

test('opening the schedules fetches the coming episodes and shows them', async () => {
  install_dialog_stand_in();
  install_observer_stand_in();
  const database = await open_seeded_database();
  const services = create_home_services(database);
  const refresh_airing_window = create_airing_refreshing({
    database,
    account: { pipeline: scripted_pipeline_of([answered_of(AIRING_ANSWER)]), now_milliseconds: () => Date.now() },
    write_log: services.log_channel.write_log,
  });
  const { container_element, dispose } = mount_view(() => <HomeScreen {...services} refresh_airing_window={refresh_airing_window} />);
  try {
    await vi.waitFor(() => expect(container_element.querySelectorAll('li')).toHaveLength(TITLES.length));
    press_labelled_button(container_element, 'released_and_schedules_view');
    await vi.waitFor(() => expect(container_element.querySelector('dialog')?.textContent).toContain(resolve_label('schedules_view')));
    press_labelled_button(container_element, 'schedules_view');
    await vi.waitFor(() => expect(container_element.querySelector('dialog li button')?.textContent).toContain('Frieren'));
  } finally {
    dispose();
    vi.unstubAllGlobals();
  }
});

/** The smallest file a first start accepts: the header line and one entry. */
const ONE_ENTRY_LINES = [
  {
    kind: CONTAINER_KIND_INITIAL_DATA,
    format_version: 1,
    release_label: '2026.12.23.02.00',
    written_by_release_number: 202612230200,
    record_counts: { media_entry: 1 },
  },
  { record_kind: INITIAL_DATA_RECORD_KINDS.media_entry, record: seeded_entry(TITLES[0] ?? '', 0) },
].map((line) => JSON.stringify(line));

test('the first start fills the open screen from the deployed copy, and the next start requests nothing', async () => {
  const database = await open_home_database();
  const deployed_copy_address = `${TEST_PAGE_ADDRESS}initial_data.gzip`;
  const first = create_test_startup(database, (file_url) =>
    Promise.resolve(
      file_url === deployed_copy_address
        ? new Response(create_gzip_byte_stream(ONE_ENTRY_LINES))
        : new Response(null, { status: file_url === TEST_PAGE_ADDRESS ? 200 : 404 }),
    ),
  );
  const { container_element, dispose } = mount_view(() => <HomeScreen {...first.services} />);
  await first.startup.start();
  await vi.waitFor(() => {
    flush();
    expect(container_element.textContent).toContain(TITLES[0]);
  });
  expect(first.requested_urls).toContain(deployed_copy_address);
  const second = create_test_startup(database, () => Promise.reject(new TypeError('no network')));
  await second.startup.start();
  expect(second.requested_urls).toEqual([]);
  dispose();
});

test('opening an entry refreshes it once, updates its card in place and never moves it', async () => {
  install_dialog_stand_in();
  install_observer_stand_in();
  const database = await open_seeded_database();
  await ensure_category_list({ database, category_id: DEFAULT_CATEGORY_ID, name: resolve_label('default_category_name') });
  await set_category_sort_choice(database, DEFAULT_CATEGORY_ID, { sort_key: SORT_KEY_POPULARITY, sort_direction: DEFAULT_SORT_DIRECTION });
  const services = create_home_services(database);
  // A popularity and a score high enough that ordering again would move the opened card to the front.
  const refreshed_score = 74;
  const refreshed_media = { status: 'FINISHED', episodes: 12, chapters: null, volumes: null, weightedScore: refreshed_score, popularity: 500 };
  let opened_media_id = 0;
  const pipeline = scripted_pipeline_of([]);
  const send_request = vi.spyOn(pipeline, 'send_request').mockImplementation(() => Promise.resolve(answered_of({ Page: { media: [{ id: opened_media_id, ...refreshed_media }] } })));
  const on_log = vi.fn();
  services.log_channel.install_sink(on_log);
  const refreshing = create_entry_refreshing({ database, account: { pipeline, now_milliseconds: () => Date.now() }, write_log: services.log_channel.write_log });
  const { container_element, dispose } = mount_view(() => (
    <HomeScreen {...services} refresh_scheduler={refreshing.scheduler} watch_refreshed_entries={refreshing.watch_refreshed_entries} />
  ));
  const find_cards = () => Array.from(container_element.querySelectorAll('li'));
  const shown_titles = () => find_cards().map((card_element) => TITLES.find((title) => card_element.textContent?.includes(title)));
  try {
    await vi.waitFor(() => expect(find_cards()).toHaveLength(TITLES.length));
    const titles_before = shown_titles();
    const last_card = find_cards().at(-1);
    opened_media_id = TITLES.indexOf(titles_before.at(-1) ?? '') + 1;
    const open_options = () => last_card?.querySelector('button')?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    open_options();
    await vi.waitFor(() => expect(last_card?.textContent).toContain(String(refreshed_score)));
    // The same card element shows the new score, at the same place.
    expect(find_cards().at(-1)).toBe(last_card);
    expect(shown_titles()).toEqual(titles_before);
    open_options();
    await new Promise((resolve) => setTimeout(resolve, REFRESH_OPENED_WINDOW_MILLISECONDS * 2));
    expect(send_request).toHaveBeenCalledTimes(1);
    expect(on_log).not.toHaveBeenCalled();
  } finally {
    dispose();
  }
});

test('cards resting in view are asked for together in one request', async () => {
  const observer = install_presence_observer_stand_in();
  const database = await open_seeded_database();
  const services = create_home_services(database);
  const refreshed_media = { status: 'FINISHED', episodes: 12, chapters: null, volumes: null, weightedScore: 74, popularity: 500 };
  const pipeline = scripted_pipeline_of([]);
  const send_request = vi.spyOn(pipeline, 'send_request').mockImplementation(() =>
    Promise.resolve(answered_of({ Page: { media: TITLES.map((_title, position) => ({ id: position + 1, ...refreshed_media })) } })),
  );
  const refreshing = create_entry_refreshing({ database, account: { pipeline, now_milliseconds: () => Date.now() }, write_log: services.log_channel.write_log });
  const { container_element, dispose } = mount_view(() => (
    <HomeScreen {...services} refresh_scheduler={refreshing.scheduler} watch_refreshed_entries={refreshing.watch_refreshed_entries} />
  ));
  const find_cards = () => Array.from(container_element.querySelectorAll('li'));
  try {
    await vi.waitFor(() => expect(find_cards()).toHaveLength(TITLES.length));
    observer.change_visibility(find_cards(), true);
    await vi.waitFor(() => expect(find_cards().every((card_element) => card_element.textContent?.includes('74'))).toBe(true));
    expect(send_request).toHaveBeenCalledTimes(1);
  } finally {
    dispose();
    vi.unstubAllGlobals();
  }
});
