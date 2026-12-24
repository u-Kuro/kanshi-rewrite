import type { category_record } from '../slices/categories';

/** The category the person chose; the first one before any choice and after the chosen one is gone. */
export function resolve_chosen_category(categories: readonly category_record[], chosen_category_id: string): category_record {
  const [first_category] = categories;
  const picked_category = categories.find((category) => category.category_id === chosen_category_id) ?? first_category;
  if (picked_category === undefined) {
    throw new Error('The home screen needs at least one category');
  }
  return picked_category;
}
