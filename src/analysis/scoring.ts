/**
 * Shared scoring primitives: weighted dimensions, grades and date math.
 */

export interface Dimension {
  /** 0-100. */
  score: number;
  /** Share of the overall score, 0-1. Weights in one scorecard sum to 1. */
  weight: number;
  /** Human-readable facts that explain the score. */
  findings: string[];
}

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export const DAY_MS = 24 * 60 * 60 * 1000;

export function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

export function weightedScore(dimensions: Record<string, Dimension>): number {
  const total = Object.values(dimensions).reduce((sum, d) => sum + clamp(d.score) * d.weight, 0);
  return Math.round(total);
}

export function toGrade(score: number): Grade {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 55) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}

/** Whole days from `from` to `to`, never negative. Returns null for missing or invalid dates. */
export function daysBetween(from: string | null | undefined, to: Date): number | null {
  if (!from) return null;
  const time = new Date(from).getTime();
  if (Number.isNaN(time)) return null;
  return Math.max(0, Math.floor((to.getTime() - time) / DAY_MS));
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/** `part / whole`, or null when `whole` is 0, so callers never produce NaN. */
export function ratio(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

/** Maps a value to the score of the first band whose upper bound it does not exceed. */
export function band(value: number, bands: Array<[max: number, score: number]>, otherwise: number): number {
  for (const [max, score] of bands) {
    if (value <= max) return score;
  }
  return otherwise;
}

export function roundOrNull(value: number | null, digits = 2): number | null {
  return value === null ? null : round(value, digits);
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
