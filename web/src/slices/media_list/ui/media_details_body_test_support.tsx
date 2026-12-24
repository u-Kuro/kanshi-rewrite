import type { trailer_services } from '../../trailers';
import type { media_details_model } from '../core/media_details_model';
import { MEDIA_DETAILS_CLASS_NAMES } from './media_details_constants';
import { MediaDetailsBody, type media_details_body_props } from './media_details_body';
import type { media_footer_facts } from './media_details_footer';
import { read_from_mounted_view } from './media_ui_test_support';

export interface footer_presses {
  readonly hidden_media_ids: readonly number[];
  readonly shown_media_ids: readonly number[];
}

export const IGNORE_MEDIA_ID = (): void => undefined;
export const NO_FOOTER_FACTS: media_footer_facts = { youtube_url: null, stored_entry: null, affinities: null };
const never_answer = () => new Promise<never>(() => undefined);
/** No player starts, for views that are not about trailers. */
export const WAITING_TRAILERS: trailer_services = { failed_trailers: { is_waiting_for_retry: never_answer, remember_failure: never_answer }, start_player: never_answer };
/** A save that never answers, for views in which nothing is saved. */
export const IGNORE_SAVE: media_details_body_props['on_save'] = never_answer;

function find_footer_button(mount_element: HTMLElement): HTMLButtonElement {
  const footer_button = mount_element.querySelector<HTMLButtonElement>(`.${MEDIA_DETAILS_CLASS_NAMES.footer_action}`);
  if (footer_button === null) {
    throw new Error('The details body has no footer action');
  }
  return footer_button;
}

function read_from_details_body<read_result>(details: media_details_model, read: (mount_element: HTMLElement) => read_result): read_result {
  return read_from_mounted_view(() => <MediaDetailsBody details={details} footer_facts={NO_FOOTER_FACTS} on_hide={IGNORE_MEDIA_ID} on_show={IGNORE_MEDIA_ID} on_save={IGNORE_SAVE} trailer_services={WAITING_TRAILERS} />, read);
}

function find_class_elements(mount_element: HTMLElement, class_name: string): Element[] {
  return Array.from(mount_element.querySelectorAll(`.${class_name}`));
}

function read_details_elements<read_value>(details: media_details_model, class_name: string, read_element: (matched_element: Element) => read_value): read_value[] {
  return read_from_details_body(details, (mount_element) => find_class_elements(mount_element, class_name).map(read_element));
}

function read_details_attributes(details: media_details_model, class_name: string, attribute_name: string): (string | null)[] {
  return read_details_elements(details, class_name, (matched_element) => matched_element.getAttribute(attribute_name));
}

/** The text of every element with the class in a details body shown for the entry. */
export function read_details_texts(details: media_details_model, class_name: string): string[] {
  return read_details_elements(details, class_name, (matched_element) => matched_element.textContent ?? '');
}

/** The href of every element with the class in a details body shown for the entry. */
export function read_details_link_urls(details: media_details_model, class_name: string): (string | null)[] {
  return read_details_attributes(details, class_name, 'href');
}

/** The src of every element with the class in a details body shown for the entry. */
export function read_details_image_urls(details: media_details_model, class_name: string): (string | null)[] {
  return read_details_attributes(details, class_name, 'src');
}

/** Mounts a details body with these props and presses its footer action. */
export function press_details_footer(body_props: Pick<media_details_body_props, 'details' | 'on_hide' | 'on_show'>): void {
  read_from_mounted_view(
    () => <MediaDetailsBody {...body_props} footer_facts={NO_FOOTER_FACTS} on_save={IGNORE_SAVE} trailer_services={WAITING_TRAILERS} />,
    (mount_element) => {
      find_footer_button(mount_element).click();
    },
  );
}

/** Presses the footer action of a details body shown for the entry and reports which callback received which media id. */
export function press_footer_action(details: media_details_model): footer_presses {
  const hidden_media_ids: number[] = [];
  const shown_media_ids: number[] = [];
  press_details_footer({
    details,
    on_hide: (media_id) => {
      hidden_media_ids.push(media_id);
    },
    on_show: (media_id) => {
      shown_media_ids.push(media_id);
    },
  });
  return { hidden_media_ids, shown_media_ids };
}
