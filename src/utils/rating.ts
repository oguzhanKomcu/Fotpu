/**
 * Normalizes rating score from backend.
 * The backend calculates averageRating as (TotalScore / (TotalVotes * 10)),
 * which returns a 0.0 - 1.0 (or up to ~1.5) normalized ratio (e.g. 0.8 for an 8.0/10 rating).
 * Frontend displays ratings on a 1.0 - 10.0 scale.
 */
export const normalizeRating = (rating?: number | null): number => {
  if (!rating || rating <= 0) return 0;
  // If backend returns normalized value (<= 1.5), multiply by 10 to get 1.0 - 10.0 scale
  if (rating <= 1.5) {
    return Math.min(10, +(rating * 10).toFixed(1));
  }
  return +rating.toFixed(1);
};

/**
 * Calculates total style score from a list of user posts.
 * Multiplies each post's rating by the number of votes and sums them up.
 */
export const calculateTotalStyleScore = (
  posts: Array<{ averageRating?: number | null; totalVotes?: number | null }>
): number => {
  if (!Array.isArray(posts) || posts.length === 0) return 0;
  return posts.reduce((sum, p) => {
    const votes = p.totalVotes || 0;
    if (votes <= 0) return sum;
    const score = normalizeRating(p.averageRating);
    return sum + Math.round(score * votes);
  }, 0);
};
