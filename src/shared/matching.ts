import type { ItemCategory, RecoveryStatus } from './constants.ts';

export interface MatchableItem {
  id: string;
  type: 'lost' | 'found';
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  date: string;
  color: string;
  brand: string;
  features: string[];
  status: RecoveryStatus;
}

export interface ComputedMatchResult {
  lostItemId: string;
  foundItemId: string;
  matchScore: number;
  reasons: string[];
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'that', 'this', 'left', 'found',
  'lost', 'desk', 'campus', 'hall', 'item', 'very', 'some', 'have', 'been',
  'about', 'into', 'over', 'small', 'large', 'good', 'looks', 'like', 'around',
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

function daysBetween(dateA: string, dateB: string): number | null {
  const a = Date.parse(`${dateA}T00:00:00Z`);
  const b = Date.parse(`${dateB}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round(Math.abs(a - b) / (1000 * 60 * 60 * 24));
}

function getLocationArea(location: string): string {
  const lower = normalizeText(location);
  if (lower.includes('library')) return 'library';
  if (lower.includes('union') || lower.includes('commons') || lower.includes('courtyard')) return 'central-campus';
  if (lower.includes('engineering') || lower.includes('science')) return 'stem-quad';
  if (lower.includes('recreation') || lower.includes('gym')) return 'recreation';
  if (lower.includes('dining') || lower.includes('cafe')) return 'dining';
  return lower.split(',')[0].trim();
}

export function computeItemMatch(
  lost: MatchableItem,
  found: MatchableItem
): ComputedMatchResult | null {
  if (lost.type !== 'lost' || found.type !== 'found') {
    return null;
  }

  let score = 0;
  const reasons: string[] = [];

  // 1. Category alignment (30 points)
  if (lost.category === found.category) {
    score += 30;
    reasons.push(`Matching category: ${lost.category}`);
  } else {
    // Allow cross-category only if strong text/feature overlap exists
    const lostWords = new Set(tokenize(`${lost.title} ${lost.description}`));
    const foundWords = tokenize(`${found.title} ${found.description}`);
    const overlap = foundWords.filter((w) => lostWords.has(w));
    if (overlap.length < 2) {
      return null;
    }
  }

  // 2. Color similarity (20 points)
  const lostColor = normalizeText(lost.color);
  const foundColor = normalizeText(found.color);
  if (lostColor && foundColor) {
    const lostColorTokens = tokenize(lostColor);
    const foundColorTokens = tokenize(foundColor);
    const sharedColors = lostColorTokens.filter((c) => foundColorTokens.includes(c));
    if (lostColor === foundColor || sharedColors.length > 0) {
      score += 20;
      reasons.push(`Color match: ${found.color || lost.color}`);
    }
  }

  // 3. Brand match (15 points)
  const lostBrand = normalizeText(lost.brand);
  const foundBrand = normalizeText(found.brand);
  if (
    lostBrand &&
    foundBrand &&
    lostBrand !== 'unknown' &&
    foundBrand !== 'unknown' &&
    lostBrand !== 'unbranded' &&
    foundBrand !== 'unbranded'
  ) {
    if (lostBrand === foundBrand || lostBrand.includes(foundBrand) || foundBrand.includes(lostBrand)) {
      score += 15;
      reasons.push(`Same brand identified: ${lost.brand}`);
    }
  }

  // 4. Visual features & description keyword overlap (up to 22 points)
  const lostFeatureTokens = new Set(
    tokenize(`${lost.title} ${lost.description} ${lost.features.join(' ')}`)
  );
  const foundFeatureTokens = Array.from(
    new Set(tokenize(`${found.title} ${found.description} ${found.features.join(' ')}`))
  );
  const sharedTokens = foundFeatureTokens.filter((t) => lostFeatureTokens.has(t));
  if (sharedTokens.length > 0) {
    const featureScore = Math.min(22, sharedTokens.length * 5);
    score += featureScore;
    const preview = sharedTokens.slice(0, 4).join(', ');
    reasons.push(`Shared visual traits: ${preview}`);
  }

  // 5. Location proximity (8 points)
  const lostLoc = normalizeText(lost.location);
  const foundLoc = normalizeText(found.location);
  if (lostLoc && foundLoc) {
    if (lostLoc === foundLoc) {
      score += 8;
      reasons.push(`Exact campus location: ${lost.location}`);
    } else if (getLocationArea(lostLoc) === getLocationArea(foundLoc)) {
      score += 6;
      reasons.push(`Nearby campus zone (${lost.location} & ${found.location})`);
    }
  }

  // 6. Temporal proximity (5 points)
  const diffDays = daysBetween(lost.date, found.date);
  if (diffDays !== null) {
    if (diffDays <= 1) {
      score += 5;
      reasons.push(diffDays === 0 ? 'Reported on the same day' : 'Reported within 24 hours');
    } else if (diffDays <= 4) {
      score += 3;
      reasons.push(`Reported within ${diffDays} days of each other`);
    }
  }

  const finalScore = Math.min(99, Math.round(score));

  if (finalScore < 45 || reasons.length === 0) {
    return null;
  }

  return {
    lostItemId: lost.id,
    foundItemId: found.id,
    matchScore: finalScore,
    reasons: reasons.slice(0, 6),
  };
}

const PROMPT_ECHO_WORDS = new Set([
  'sticker', 'initials', 'bottom', 'written', 'mark', 'marks', 'base', 'side',
  'anywhere', 'plain', 'bottle', 'keys', 'keyring', 'none', 'nothing', 'there',
]);

/**
 * Computes a deterministic overlap signal for Admins comparing private reference answers
 * with claimant-submitted answers. Only ever invoked inside the Admin Review panel.
 */
export function scoreOwnershipAlignment(
  privateDetails: string,
  expectedAnswers: string[],
  claimantAnswers: string[],
  additionalProof: string
): { score: number; matchedKeywords: string[] } {
  const referenceTokens = Array.from(
    new Set(
      tokenize(`${privateDetails} ${expectedAnswers.join(' ')}`).filter(
        (t) => !PROMPT_ECHO_WORDS.has(t)
      )
    )
  );
  if (referenceTokens.length === 0) {
    return { score: 0, matchedKeywords: [] };
  }
  const claimantTokenSet = new Set(
    tokenize(`${claimantAnswers.join(' ')} ${additionalProof}`).filter(
      (t) => !PROMPT_ECHO_WORDS.has(t)
    )
  );
  const matchedKeywords = referenceTokens.filter((token) => claimantTokenSet.has(token));
  const ratio = matchedKeywords.length / Math.min(referenceTokens.length, 8);
  return {
    score: Math.min(100, Math.round(ratio * 100)),
    matchedKeywords: matchedKeywords.slice(0, 8),
  };
}
