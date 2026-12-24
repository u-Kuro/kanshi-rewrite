export function second_copy(entry_list: Entry[]): string {
  return entry_list.filter((entry_item) => entry_item.is_active).map((entry_item) => entry_item.label).join(', ');
}
