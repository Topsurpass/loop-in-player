/**
 * Small fuzzy matcher for the library search box.
 *
 * Deliberately hand rolled rather than pulled from a library: the corpus is a
 * few thousand strings held in memory, the whole thing runs on every keystroke,
 * and the scoring rules below ("prefix beats word start beats scattered") are
 * what makes searching a music library feel right. A generic matcher would need
 * as much configuration as this is code.
 */

export interface FuzzyMatch<T> {
	item: T;
	score: number;
	/** Indices into the matched haystack, for highlighting. */
	indices: number[];
}

const SCORE_EXACT = 1000;
const SCORE_PREFIX = 400;
const SCORE_WORD_BOUNDARY = 120;
const SCORE_CONSECUTIVE = 24;
const SCORE_CHARACTER = 8;
const PENALTY_GAP = 2;
const PENALTY_LENGTH = 0.4;

function isWordBoundary(haystack: string, index: number): boolean {
	if (index === 0) return true;
	const previous = haystack[index - 1];
	return (
		previous === " " ||
		previous === "-" ||
		previous === "_" ||
		previous === "(" ||
		previous === "."
	);
}

/**
 * Score a single needle against a single haystack.
 *
 * Returns `null` when the needle is not a subsequence of the haystack, which is
 * the fast rejection path for the common case of a long query.
 */
export function fuzzyScore(
	needle: string,
	haystack: string,
): FuzzyMatch<string> | null {
	const query = needle.trim().toLowerCase();
	const target = haystack.toLowerCase();

	if (query.length === 0) return { item: haystack, score: 0, indices: [] };
	if (query.length > target.length) return null;

	if (target === query) {
		return {
			item: haystack,
			score: SCORE_EXACT,
			indices: [...target].map((_, i) => i),
		};
	}

	const indices: number[] = [];
	let score = 0;
	let cursor = 0;
	let previousIndex = -1;

	for (const character of query) {
		const found = target.indexOf(character, cursor);
		if (found === -1) return null;

		score += SCORE_CHARACTER;
		if (isWordBoundary(target, found)) score += SCORE_WORD_BOUNDARY;
		if (found === previousIndex + 1) score += SCORE_CONSECUTIVE;
		else if (previousIndex !== -1)
			score -= (found - previousIndex - 1) * PENALTY_GAP;

		indices.push(found);
		previousIndex = found;
		cursor = found + 1;
	}

	if (target.startsWith(query)) score += SCORE_PREFIX;

	// Prefer the shorter of two otherwise equal matches, so typing "hey" ranks
	// "Hey Jude" above "They Say Hey Somewhere".
	score -= target.length * PENALTY_LENGTH;

	return { item: haystack, score, indices };
}

/**
 * Rank `items` against `query`, keeping only matches.
 *
 * `fields` returns the searchable strings for an item; the best scoring field
 * wins, so a hit on the title outranks a weaker hit on the album.
 */
export function fuzzySearch<T>(
	items: readonly T[],
	query: string,
	fields: (item: T) => readonly string[],
	limit = Number.POSITIVE_INFINITY,
): FuzzyMatch<T>[] {
	const trimmed = query.trim();
	if (trimmed.length === 0) {
		return items
			.slice(0, limit === Number.POSITIVE_INFINITY ? undefined : limit)
			.map((item) => ({
				item,
				score: 0,
				indices: [],
			}));
	}

	const results: FuzzyMatch<T>[] = [];

	for (const item of items) {
		let best: FuzzyMatch<string> | null = null;
		for (const field of fields(item)) {
			const match = fuzzyScore(trimmed, field);
			if (match && (!best || match.score > best.score)) best = match;
		}
		if (best)
			results.push({ item, score: best.score, indices: best.indices });
	}

	results.sort((a, b) => b.score - a.score);
	return limit === Number.POSITIVE_INFINITY
		? results
		: results.slice(0, limit);
}
