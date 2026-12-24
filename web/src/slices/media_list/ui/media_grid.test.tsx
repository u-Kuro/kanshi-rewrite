import { describe, expect, it } from 'vitest';
import { MEDIA_TYPE, resolve_label } from '../../../kernel';
import { NO_TITLES } from '../core/media_filter_subject_test_support';
import { MEDIA_GRID_CLASS_NAMES } from './media_grid_constants';
import { count_mounted_cards, flag_mounted_cards_holding, read_mounted_texts } from './media_grid_test_support';
import { make_card } from './media_ui_test_support';

const FIRST_MEDIA_ID = 11;
const SECOND_MEDIA_ID = 12;
const FIRST_TITLE = 'First grid title';
const SECOND_TITLE = 'Second grid title';
const FIRST_SCORE = 70;

describe('media grid', () => {
  it('renders one card per card model, in the order given', () => {
    const cards = [
      make_card({ media_id: FIRST_MEDIA_ID, title: { ...NO_TITLES, english: FIRST_TITLE } }),
      make_card({ media_id: SECOND_MEDIA_ID, title: { ...NO_TITLES, english: SECOND_TITLE } }),
    ];
    expect(count_mounted_cards(cards)).toBe(cards.length);
    expect(read_mounted_texts(cards, MEDIA_GRID_CLASS_NAMES.card_title)).toEqual([FIRST_TITLE, SECOND_TITLE]);
  });

  it('renders no card for an empty page', () => {
    expect(count_mounted_cards([])).toBe(0);
  });

  it('shows the badge text of an anime card and of a manga card', () => {
    const cards = [make_card({ media_id: FIRST_MEDIA_ID, type: MEDIA_TYPE.anime }), make_card({ media_id: SECOND_MEDIA_ID, type: MEDIA_TYPE.manga })];
    expect(read_mounted_texts(cards, MEDIA_GRID_CLASS_NAMES.card_type_badge)).toEqual([resolve_label('media_type_anime'), resolve_label('media_type_manga')]);
  });

  it('shows no badge for a card without a type badge label', () => {
    const cards = [{ ...make_card({ media_id: FIRST_MEDIA_ID }), type_badge_label_key: null }];
    expect(flag_mounted_cards_holding(cards, MEDIA_GRID_CLASS_NAMES.card_type_badge)).toEqual([false]);
  });

  it('marks only the card that is hidden in the chosen category', () => {
    const cards = [make_card({ media_id: FIRST_MEDIA_ID }, [FIRST_MEDIA_ID]), make_card({ media_id: SECOND_MEDIA_ID }, [FIRST_MEDIA_ID])];
    expect(flag_mounted_cards_holding(cards, MEDIA_GRID_CLASS_NAMES.card_hidden_marker)).toEqual([true, false]);
    expect(read_mounted_texts(cards, MEDIA_GRID_CLASS_NAMES.card_hidden_marker)).toEqual([resolve_label('media_hidden_marker')]);
  });

  it('shows the missing-title label for a card whose entry has no title at all', () => {
    const cards = [make_card({ media_id: FIRST_MEDIA_ID, title: NO_TITLES })];
    expect(read_mounted_texts(cards, MEDIA_GRID_CLASS_NAMES.card_title)).toEqual([resolve_label('media_fact_missing')]);
  });

  it('shows the score only for an entry that has one', () => {
    const cards = [make_card({ media_id: FIRST_MEDIA_ID, weighted_score: FIRST_SCORE }), make_card({ media_id: SECOND_MEDIA_ID, weighted_score: null })];
    expect(read_mounted_texts(cards, MEDIA_GRID_CLASS_NAMES.card_score)).toEqual([String(FIRST_SCORE)]);
  });
});
