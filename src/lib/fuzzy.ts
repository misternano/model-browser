/**
 * A small fzf-style fuzzy matcher.
 *
 * The query is split on whitespace; every token must match (as a
 * subsequence) somewhere in the target. Matches in the file name score higher
 * than matches in the directory, as do consecutive characters and characters
 * at word boundaries.
 */

export interface FuzzyResult {
  score: number;
  /** Matched character indices into the full path */
  positions: number[];
}

const SCORE_MATCH = 16;
const BONUS_BOUNDARY = 10;
const BONUS_CONSECUTIVE = 12;
const BONUS_FIRST_CHAR = 8;
const PENALTY_GAP = 1;
const BONUS_NAME = 1.5;

function isBoundary(text: string, i: number): boolean {
  if (i === 0) return true;
  const prev = text[i - 1];
  const cur = text[i];
  if (/[\s/_\-.\\()[\]]/.test(prev)) return true;
  // camelCase / digit boundaries
  if (prev >= 'a' && prev <= 'z' && cur >= 'A' && cur <= 'Z') return true;
  if (!/\d/.test(prev) && /\d/.test(cur)) return true;
  return false;
}

/** Find the best-scoring subsequence of `needle` in `hay` (both already lowercased for comparison). */
function matchToken(
  needle: string,
  hayLower: string,
  hay: string,
  from: number,
  to: number,
): { score: number; positions: number[] } | null {
  const n = needle.length;
  if (n === 0) return { score: 0, positions: [] };
  if (to - from < n) return null;

  let best: { score: number; positions: number[] } | null = null;

  // Try every possible start position of the first character, run a greedy
  // match from there (preferring boundary hits), and keep the best.
  let start = hayLower.indexOf(needle[0], from);
  let attempts = 0;
  while (start !== -1 && start < to && attempts < 24) {
    attempts++;
    const positions = [start];
    let ok = true;
    let pos = start + 1;
    for (let k = 1; k < n; k++) {
      const ch = needle[k];
      // Prefer an immediate consecutive char, otherwise the next boundary
      // occurrence, otherwise the next occurrence.
      if (hayLower[pos] === ch && pos < to) {
        positions.push(pos);
        pos++;
        continue;
      }
      let next = hayLower.indexOf(ch, pos);
      if (next === -1 || next >= to) {
        ok = false;
        break;
      }
      let probe = next;
      while (probe !== -1 && probe < to && !isBoundary(hay, probe)) probe = hayLower.indexOf(ch, probe + 1);
      // Only take the boundary hit if the rest of the needle still fits after it
      if (probe !== -1 && probe < to && fits(needle, k + 1, hayLower, probe + 1, to)) next = probe;
      positions.push(next);
      pos = next + 1;
    }
    if (ok) {
      const score = scorePositions(positions, hay, from);
      if (!best || score > best.score) best = { score, positions };
    }
    start = hayLower.indexOf(needle[0], start + 1);
  }
  return best;
}

function fits(needle: string, k: number, hayLower: string, pos: number, to: number) {
  for (; k < needle.length; k++) {
    const next = hayLower.indexOf(needle[k], pos);
    if (next === -1 || next >= to) return false;
    pos = next + 1;
  }
  return true;
}

function scorePositions(positions: number[], hay: string, from: number) {
  let score = 0;
  for (let i = 0; i < positions.length; i++) {
    const p = positions[i];
    score += SCORE_MATCH;
    if (isBoundary(hay, p)) score += BONUS_BOUNDARY;
    if (i === 0 && p === from) score += BONUS_FIRST_CHAR;
    if (i > 0) {
      const gap = p - positions[i - 1] - 1;
      if (gap === 0) score += BONUS_CONSECUTIVE;
      else score -= Math.min(gap, 12) * PENALTY_GAP;
    }
  }
  return score;
}

export function prepareQuery(query: string): string[] {
  return query.toLowerCase().trim().split(/\s+/).filter(Boolean);
}

/**
 * Match all `tokens` against `path`. `nameStart` is the index where the file
 * name begins inside `path`.
 */
export function fuzzyMatch(tokens: string[], path: string, pathLower: string, nameStart: number): FuzzyResult | null {
  if (!tokens.length) return { score: 0, positions: [] };
  let total = 0;
  const all: number[] = [];
  for (const token of tokens) {
    // Prefer matching in the file name
    const inName = matchToken(token, pathLower, path, nameStart, path.length);
    const inPath = matchToken(token, pathLower, path, 0, path.length);
    let pick: { score: number; positions: number[] } | null = null;
    if (inName) pick = { score: inName.score * BONUS_NAME, positions: inName.positions };
    if (inPath && (!pick || inPath.score > pick.score)) pick = inPath;
    if (!pick) return null;
    total += pick.score;
    for (const p of pick.positions) all.push(p);
  }
  // Exact substring in name is a strong signal
  const joined = tokens.join(' ');
  const nameLower = pathLower.slice(nameStart);
  if (nameLower.includes(joined)) total += 40;
  if (nameLower.startsWith(joined)) total += 30;
  // Slightly prefer shorter paths
  total -= path.length * 0.05;
  all.sort((a, b) => a - b);
  return { score: total, positions: [...new Set(all)] };
}

/** Split text into highlighted / plain segments for rendering */
export function highlightSegments(
  text: string,
  positions: number[] | undefined,
  offset = 0,
): { text: string; hit: boolean }[] {
  if (!positions?.length) return [{ text, hit: false }];
  const set = new Set(positions);
  const segs: { text: string; hit: boolean }[] = [];
  let cur = '';
  let curHit = false;
  for (let i = 0; i < text.length; i++) {
    const hit = set.has(i + offset);
    if (i === 0) curHit = hit;
    if (hit !== curHit) {
      segs.push({ text: cur, hit: curHit });
      cur = '';
      curHit = hit;
    }
    cur += text[i];
  }
  if (cur) segs.push({ text: cur, hit: curHit });
  return segs;
}
