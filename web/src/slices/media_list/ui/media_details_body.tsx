import { Show } from 'solid-js';
import type { trailer_services } from '../../trailers';
import { TrailerView } from '../../trailers/ui';
import { build_description_nodes } from './media_description_nodes';
import { format_card_title, format_card_type_badge } from './media_card_text';
import { LAZY_IMAGE_LOADING } from '../../../kernel/view/image_constants';
import { MEDIA_DETAILS_CLASS_NAMES } from './media_details_constants';
import { format_details_format, format_details_length, format_details_popularity, format_details_release_status, format_details_score, format_details_season, format_details_tag_chips } from './media_details_text';
import { MediaDetailsFooter, type media_details_footer_props } from './media_details_footer';
import { MediaFactChips } from './media_fact_chips';
import { MediaFactText } from './media_fact_text';

export interface media_details_body_props extends media_details_footer_props {
  readonly trailer_services: trailer_services;
}

/** The body of the details popup: the facts of one entry and the footer with its actions. */
export function MediaDetailsBody(props: media_details_body_props) {
  return (
    <article class={MEDIA_DETAILS_CLASS_NAMES.body}>
      <Show when={props.details.banner_url}>{(banner_url) => <img class={MEDIA_DETAILS_CLASS_NAMES.banner} src={banner_url()} alt="" loading={LAZY_IMAGE_LOADING} />}</Show>
      <Show when={props.details.trailer} fallback={<img class={MEDIA_DETAILS_CLASS_NAMES.cover} src={props.details.cover_image_url} alt="" loading={LAZY_IMAGE_LOADING} />}>
        {(trailer) => (
          <TrailerView
            trailer_id={trailer().trailer_id}
            search_url={trailer().search_url}
            cover_image_url={props.details.cover_image_url}
            failed_trailers={props.trailer_services.failed_trailers}
            start_player={props.trailer_services.start_player}
          />
        )}
      </Show>
      <h2 class={MEDIA_DETAILS_CLASS_NAMES.title}>{format_card_title(props.details)}</h2>
      <MediaFactText fact_text={format_card_type_badge(props.details)} class_name={MEDIA_DETAILS_CLASS_NAMES.type_badge} />
      <MediaFactText fact_text={format_details_score(props.details)} class_name={MEDIA_DETAILS_CLASS_NAMES.score} />
      <MediaFactText fact_text={format_details_popularity(props.details)} class_name={MEDIA_DETAILS_CLASS_NAMES.popularity} />
      <MediaFactText fact_text={format_details_format(props.details)} class_name={MEDIA_DETAILS_CLASS_NAMES.format} />
      <MediaFactText fact_text={format_details_season(props.details)} class_name={MEDIA_DETAILS_CLASS_NAMES.season} />
      <MediaFactText fact_text={format_details_release_status(props.details)} class_name={MEDIA_DETAILS_CLASS_NAMES.release_status} />
      <Show when={format_details_length(props.details)}>
        {(length_text) => <MediaFactText fact_text={length_text()} class_name={MEDIA_DETAILS_CLASS_NAMES.length} />}
      </Show>
      <MediaFactChips chip_texts={props.details.studio_names} list_class_name={MEDIA_DETAILS_CLASS_NAMES.studios} chip_class_name={MEDIA_DETAILS_CLASS_NAMES.studio} />
      <MediaFactChips chip_texts={props.details.genre_names} list_class_name={MEDIA_DETAILS_CLASS_NAMES.genres} chip_class_name={MEDIA_DETAILS_CLASS_NAMES.genre} />
      <MediaFactChips chip_texts={format_details_tag_chips(props.details)} list_class_name={MEDIA_DETAILS_CLASS_NAMES.tags} chip_class_name={MEDIA_DETAILS_CLASS_NAMES.tag} />
      <Show when={props.details.description}>
        {(description) => <div class={MEDIA_DETAILS_CLASS_NAMES.description}>{build_description_nodes(description())}</div>}
      </Show>
      <MediaDetailsFooter {...props} />
    </article>
  );
}
