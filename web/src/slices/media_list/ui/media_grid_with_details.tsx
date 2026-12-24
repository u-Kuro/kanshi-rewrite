import { MediaEntryOverlays, type media_entry_overlays_props } from './media_entry_overlays';
import { MediaGrid, type media_grid_props } from './media_grid';

export type media_grid_with_details_props = Omit<media_grid_props, 'on_open' | 'on_open_options'> &
  Omit<media_entry_overlays_props, 'shown_media_ids' | 'children'>;

/** The media grid: a press on a card opens its details, a long press its options. */
export function MediaGridWithDetails(props: media_grid_with_details_props) {
  return (
    <MediaEntryOverlays {...props} shown_media_ids={props.cards.map((card) => card.media_id)}>
      {(actions) => <MediaGrid cards={props.cards} on_open={actions.open_details} on_open_options={actions.open_options} />}
    </MediaEntryOverlays>
  );
}
