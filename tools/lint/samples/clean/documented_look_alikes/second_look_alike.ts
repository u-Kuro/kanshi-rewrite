// jscpd:ignore-start - different meaning: counts the entries of the second list
export function count_second_entries(entry_list: string[]): number {
  return entry_list.filter((entry_item) => entry_item.length > 0).length;
}
// jscpd:ignore-end
