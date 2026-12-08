import { describe, expect, it } from 'vitest';
import {
  band,
  clamp,
  daysBetween,
  median,
  ratio,
  round,
  roundOrNull,
  toGrade,
  weightedScore
} from '../../src/analysis/scoring.js';

describe('scoring primitives', () => {
  it.each([
    [100, 'A'],
    [85, 'A'],
    [84, 'B'],
    [70, 'B'],
    [69, 'C'],
    [55, 'C'],
    [54, 'D'],
    [40, 'D'],
    [39, 'F'],
    [0, 'F']
  ] as const)('[PRD-002] grades %i as %s', (score, grade) => {
    expect(toGrade(score)).toBe(grade);
  });

  it('[PRD-002] computes the rounded weighted sum and clamps out-of-range scores', () => {
    expect(weightedScore({ a: { score: 100, weight: 0.25, findings: [] }, b: { score: 51, weight: 0.75, findings: [] } })).toBe(
      63
    );
    expect(weightedScore({ a: { score: 140, weight: 1, findings: [] } })).toBe(100);
    expect(clamp(-5)).toBe(0);
  });

  it('[PRD-008] never produces NaN for empty inputs', () => {
    expect(ratio(0, 0)).toBeNull();
    expect(ratio(1, 4)).toBe(0.25);
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(roundOrNull(null)).toBeNull();
    expect(roundOrNull(0.12345)).toBe(0.12);
    expect(round(1.005, 1)).toBe(1);
  });

  it('[PRD-008] treats missing, invalid and future dates safely', () => {
    const now = new Date('2026-06-15T12:00:00Z');
    expect(daysBetween(null, now)).toBeNull();
    expect(daysBetween('', now)).toBeNull();
    expect(daysBetween('not a date', now)).toBeNull();
    expect(daysBetween('2026-06-20T00:00:00Z', now)).toBe(0);
    expect(daysBetween('2026-06-05T12:00:00Z', now)).toBe(10);
  });

  it('[PRD-004] picks the first band whose bound is not exceeded', () => {
    const bands: Array<[number, number]> = [
      [30, 60],
      [90, 40],
      [365, 20]
    ];
    expect(band(30, bands, 0)).toBe(60);
    expect(band(31, bands, 0)).toBe(40);
    expect(band(365, bands, 0)).toBe(20);
    expect(band(366, bands, 0)).toBe(0);
  });
});
