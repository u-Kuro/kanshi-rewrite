import { describe, expect, test } from 'vitest';
import { fold_search_text } from './search_folding';

describe('folding a text for search', () => {
  test.each([
    ['letter case', 'Steins;GATE', 'steinsgate'],
    ['spaces and punctuation', 'Re: Zero - Break Time!', 'rezerobreaktime'],
    ['accents', 'Pokémon Évolution', 'pokemonevolution'],
    ['full-width forms', 'ＭＯＢ　１００', 'mob100'],
    ['half-width kana', 'ﾓﾌﾞ', 'モブ'.normalize('NFKD').replace(/\p{M}/gu, '')],
    ['letters of other scripts', 'Мастер и Маргарита', 'мастеримаргарита'.normalize('NFKD').replace(/\p{M}/gu, '')],
  ])('ignores %s', (case_name, written_text, folded_text) => {
    expect(fold_search_text(written_text), case_name).toBe(folded_text);
  });
});
