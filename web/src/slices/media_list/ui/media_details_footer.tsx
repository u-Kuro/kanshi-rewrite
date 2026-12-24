import { resolve_label } from '../../../kernel';
import { ListEntrySummary, type list_entry_drawer_props } from '../../list_editing/ui';
import type { user_list_entry_record } from '../../user_list';
import { read_listed_media_type, type media_details_model } from '../core/media_details_model';
import { MEDIA_DETAILS_CLASS_NAMES } from './media_details_constants';
import { ExternalLink } from '../../../kernel/view/external_link';
import { MediaHideOrShowButton } from './media_hide_or_show_button';
import { MediaItemAffinities, type media_item_affinities_source } from './media_item_affinities';

/** What the footer needs of one entry beyond the facts the popup lists. */
export interface media_footer_facts {
  /** The trailer or search address on YouTube, or null while none can be built. */
  readonly youtube_url: string | null;
  readonly stored_entry: user_list_entry_record | null;
  /** Null until a recommendation result holds rankings. */
  readonly affinities: media_item_affinities_source | null;
}

export interface media_details_footer_props {
  readonly details: media_details_model;
  readonly footer_facts: media_footer_facts;
  readonly on_hide: (media_id: number) => void;
  readonly on_show: (media_id: number) => void;
  readonly on_save: list_entry_drawer_props['on_save'];
}

/** The five actions of one entry (U5): Hide or Show, YouTube, AniList, edit and Item Affinities. */
export function MediaDetailsFooter(props: media_details_footer_props) {
  return (
    <footer class={MEDIA_DETAILS_CLASS_NAMES.footer}>
      <MediaHideOrShowButton details={props.details} class_name={MEDIA_DETAILS_CLASS_NAMES.footer_action} on_hide={props.on_hide} on_show={props.on_show} />
      <ExternalLink link_url={props.footer_facts.youtube_url} link_text={resolve_label('youtube_action')} class_name={MEDIA_DETAILS_CLASS_NAMES.footer_link} />
      <ExternalLink link_url={props.details.anilist_page_url} link_text={resolve_label('anilist_action')} class_name={MEDIA_DETAILS_CLASS_NAMES.footer_link} />
      <ListEntrySummary
        media_id={props.details.media_id}
        media_type={read_listed_media_type(props.details)}
        stored_entry={props.footer_facts.stored_entry}
        on_save={props.on_save}
      />
      <MediaItemAffinities affinities={props.footer_facts.affinities} />
    </footer>
  );
}
