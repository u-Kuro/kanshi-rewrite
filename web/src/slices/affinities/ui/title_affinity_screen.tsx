import { rankings_of_title, type title_item_names } from '../core/title_rankings';
import { AffinityScreen, type affinity_screen_props } from './affinity_screen';

export interface title_affinity_screen_props extends Pick<affinity_screen_props, 'rankings' | 'tag_ranks'> {
  readonly item_names: title_item_names;
}

/** The ranked affinities of one title: the home screen over only the items the title has. */
export function TitleAffinityScreen(props: title_affinity_screen_props) {
  return <AffinityScreen rankings={rankings_of_title(props.rankings, props.item_names)} heading_label="item_affinities" tag_ranks={props.tag_ranks} />;
}
