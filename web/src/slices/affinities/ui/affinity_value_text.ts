/** A value above 0 carries its sign, so likes and dislikes read apart without the bar color. */
export function format_affinity_value(affinity_value: number): string {
  return affinity_value > 0 ? `+${String(affinity_value)}` : String(affinity_value);
}
