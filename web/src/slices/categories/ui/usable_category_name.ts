/** A name with its outer spaces removed, or undefined when nothing is left, so a blank name never reaches the store. */
export function usable_category_name(typed_name: string): string | undefined {
  const trimmed_name = typed_name.trim();
  return trimmed_name === '' ? undefined : trimmed_name;
}
