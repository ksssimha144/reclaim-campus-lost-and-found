import { describe, expect, it } from 'vitest';
import { buildDemoSeedData } from '../src/data/demoData.ts';
import {
  computeItemMatch,
  scoreOwnershipAlignment,
} from '../src/shared/matching.ts';

describe('RECLAIM Matching & Privacy Engine', () => {
  const demo = buildDemoSeedData('uid-owner-1', 'Alex Campus');
  const lostBottle = demo.items.find((i) => i.id === 'demo-lost-bottle')!;
  const foundBottle = demo.items.find((i) => i.id === 'demo-found-bottle')!;
  const lostKeys = demo.items.find((i) => i.id === 'demo-lost-keys')!;
  const foundKeys = demo.items.find((i) => i.id === 'demo-found-keys')!;

  it('matches the demo black water bottles with high confidence and clear reasons', () => {
    const result = computeItemMatch(lostBottle, foundBottle);
    expect(result).not.toBeNull();
    expect(result!.matchScore).toBeGreaterThanOrEqual(80);
    expect(result!.reasons.some((r) => r.includes('Water Bottle'))).toBe(true);
    expect(result!.reasons.some((r) => r.toLowerCase().includes('black'))).toBe(true);
    expect(result!.reasons.some((r) => r.includes('Hydro Flask'))).toBe(true);
  });

  it('matches the demo campus key sets with high confidence', () => {
    const result = computeItemMatch(lostKeys, foundKeys);
    expect(result).not.toBeNull();
    expect(result!.matchScore).toBeGreaterThanOrEqual(80);
    expect(result!.reasons.some((r) => r.includes('Keys'))).toBe(true);
    expect(result!.reasons.some((r) => r.includes('Yale'))).toBe(true);
  });

  it('does not falsely match unrelated items (water bottle vs keys)', () => {
    expect(computeItemMatch(lostBottle, foundKeys)).toBeNull();
    expect(computeItemMatch(lostKeys, foundBottle)).toBeNull();
  });

  it('rejects comparing two lost items or two found items', () => {
    expect(computeItemMatch(lostBottle, lostKeys)).toBeNull();
    expect(computeItemMatch(foundBottle, foundKeys)).toBeNull();
  });

  it('keeps private ownership details strictly separated from public catalog items', () => {
    for (const item of demo.items) {
      expect('privateDetails' in item).toBe(false);
      expect('expectedAnswers' in item).toBe(false);
    }
    expect(demo.privateOwnershipRecords.length).toBe(2);
  });

  it('scores accurate claimant ownership answers significantly higher than guesses', () => {
    const privateBottle = demo.privateOwnershipRecords.find(
      (r) => r.itemId === 'demo-lost-bottle'
    )!;

    const accurate = scoreOwnershipAlignment(
      privateBottle.privateDetails,
      privateBottle.expectedAnswers,
      [
        'There is a vertical silver scratch near the bottom stainless rim',
        'My initials K.S. are written on the bottom in silver Sharpie',
      ],
      'Bought last semester, has faint circular sticker residue underneath'
    );

    const guess = scoreOwnershipAlignment(
      privateBottle.privateDetails,
      privateBottle.expectedAnswers,
      ['Blue sticker on the lid', 'No initials anywhere'],
      'Plain bottle'
    );

    expect(accurate.score).toBeGreaterThan(guess.score);
    expect(accurate.score).toBeGreaterThanOrEqual(50);
    expect(guess.score).toBeLessThan(25);
  });
});
