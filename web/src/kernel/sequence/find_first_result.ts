/** Tries the candidates one at a time, from first to last, and gives the first result that is not undefined. */
export async function find_first_result<candidate, found>(
  candidates: readonly candidate[],
  try_candidate: (candidate_to_try: candidate) => Promise<found | undefined>,
): Promise<found | undefined> {
  const [next_candidate, ...remaining_candidates] = candidates;
  if (next_candidate === undefined) {
    return undefined;
  }
  return (await try_candidate(next_candidate)) ?? find_first_result(remaining_candidates, try_candidate);
}
