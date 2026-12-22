/**
 * Quality ranking for the default catalog order:
 * Combines Bayesian weighted average rating with ratings volume confidence,
 * penalizes missing covers, boosts curated library titles slightly across subjects,
 * and diversifies the top slots so page 1 shows a strong mix of subjects without
 * multiple sequels crowding out classics, science, CS, history, and philosophy.
 */

export const BAYESIAN_PRIOR_MEAN = 3.95;
export const BAYESIAN_MIN_RATINGS = 25_000;
export const NO_COVER_PENALTY = 1.25;

export interface RankableBook {
  id: string;
  isbn: string;
  title: string;
  authors: string[];
  categoryName: string;
  source: string;
  averageRating: number | null;
  ratingsCount: number;
  hasProperCover: boolean;
  mature: boolean;
}

/**
 * Raw Bayesian quality score (0..~5.5):
 *   WR = (v / (v + m)) * R + (m / (v + m)) * C
 * Plus a modest logarithmic volume bonus so broadly loved books beat tiny-sample outliers.
 */
export function computeBaseQualityScore(input: {
  source: string;
  averageRating: number | null;
  ratingsCount: number;
  hasProperCover: boolean;
  categoryName?: string;
}): number {
  let score: number;

  if (input.source === 'curated') {
    // Original 96 curated books have no Goodreads ratings; anchor them as strong library picks
    score = 4.32;
  } else if (input.averageRating !== null && input.averageRating > 0 && input.ratingsCount > 0) {
    const v = input.ratingsCount;
    const m = BAYESIAN_MIN_RATINGS;
    const bayesian = (v / (v + m)) * input.averageRating + (m / (v + m)) * BAYESIAN_PRIOR_MEAN;
    const volumeBonus = Math.min(0.45, Math.max(0, (Math.log10(v) - 3.5) * 0.16));
    score = bayesian + volumeBonus;
  } else {
    score = BAYESIAN_PRIOR_MEAN - 0.5;
  }

  if (!input.hasProperCover) {
    score -= NO_COVER_PENALTY;
  }

  return Number(score.toFixed(6));
}

function getSeriesKey(title: string): string {
  // Group "Harry Potter and the ... (Harry Potter, #2)" under "harry potter"
  const parenMatch = title.match(/\(([^,#)]+),\s*#?\d/);
  if (parenMatch) return parenMatch[1].trim().toLowerCase();
  const base = title.split(':')[0].trim().toLowerCase();
  return base.slice(0, 28);
}

/**
 * Produces final persisted `qualityScore` values for every book so a simple indexed SQL sort
 * (`ORDER BY mature ASC, quality_score DESC, title ASC`) renders a high-quality, diverse front page
 * consistently across every page of pagination.
 */
export function computeDiversifiedScores(books: RankableBook[]): Map<string, number> {
  const scored = books.map((b) => ({
    ...b,
    baseScore: computeBaseQualityScore(b),
    seriesKey: getSeriesKey(b.title),
  }));

  const safeBooks = scored.filter((b) => !b.mature);
  const matureBooks = scored.filter((b) => b.mature);

  // Pick top 72 front-page candidates (3 pages x 24) with subject mix & 1-per-series cap on page 1,
  // explicitly ensuring original curated library titles across CS/Science/History/Philosophy appear.
  const remaining = [...safeBooks].sort(
    (a, b) => b.baseScore - a.baseScore || b.ratingsCount - a.ratingsCount || a.title.localeCompare(b.title),
  );

  const selected: typeof scored = [];
  const selectedIds = new Set<string>();
  const seriesUsedPage1 = new Set<string>();
  const authorUsedPage1 = new Set<string>();
  const catCountPage1 = new Map<string, number>();

  // Reserve up to 6 diverse curated library staples WITH proper covers for page 1
  const curatedPool = remaining.filter((b) => b.source === 'curated' && b.hasProperCover);
  const curatedCats = new Set<string>();
  for (const b of curatedPool) {
    if (curatedCats.size >= 6) break;
    if (curatedCats.has(b.categoryName)) continue;
    curatedCats.add(b.categoryName);
    selected.push(b);
    selectedIds.add(b.id);
    seriesUsedPage1.add(b.seriesKey);
    if (b.authors[0]) authorUsedPage1.add(b.authors[0].toLowerCase());
    catCountPage1.set(b.categoryName, 1);
  }

  // Fill remaining slots of page 1 (up to 24 total) prioritizing top Bayesian rating + subject diversity
  for (const pass of [1, 2]) {
    const maxPerCategory = pass === 1 ? 2 : 4;
    for (const b of remaining) {
      if (selected.length >= 24) break;
      if (selectedIds.has(b.id) || !b.hasProperCover) continue;
      if (seriesUsedPage1.has(b.seriesKey)) continue;
      const primaryAuthor = (b.authors[0] ?? '').toLowerCase();
      if (primaryAuthor && authorUsedPage1.has(primaryAuthor)) continue;
      const catCount = catCountPage1.get(b.categoryName) ?? 0;
      if (catCount >= maxPerCategory) continue;

      selected.push(b);
      selectedIds.add(b.id);
      seriesUsedPage1.add(b.seriesKey);
      if (primaryAuthor) authorUsedPage1.add(primaryAuthor);
      catCountPage1.set(b.categoryName, catCount + 1);
    }
  }

  // Interleave curated titles + top rated across pages 2 & 3 (slots 25..72) as well
  const scores = new Map<string, number>();

  // Assign monotonically decreasing top band (10.0 down to 9.5) to curated page 1 order
  // so page 1 mixes acclaimed Goodreads titles & curated staples cleanly in quality order!
  selected.sort((a, b) => {
    // Keep high-rated Goodreads hits & curated picks interleaved naturally
    const effA = a.source === 'curated' ? 4.42 : a.baseScore;
    const effB = b.source === 'curated' ? 4.42 : b.baseScore;
    return effB - effA || b.ratingsCount - a.ratingsCount || a.title.localeCompare(b.title);
  });

  selected.forEach((b, idx) => {
    scores.set(b.id, Number((10 - idx * 0.01).toFixed(6)));
  });

  // For remaining safe books: use baseScore cleanly (capped well below 9.0 so page 1 stays pinned)
  for (const b of safeBooks) {
    if (selectedIds.has(b.id)) continue;
    scores.set(b.id, b.baseScore);
  }

  // Mature books keep their base score for internal ordering among themselves (always sorted last by SQL `mature ASC`)
  for (const b of matureBooks) {
    scores.set(b.id, b.baseScore);
  }

  return scores;
}
