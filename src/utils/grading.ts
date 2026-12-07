import { AcademicStanding, Prisma } from "../../generated/prisma/client";

export const toNum = (v: Prisma.Decimal | number | null | undefined): number =>
  v === null || v === undefined ? 0 : Number(v);

/** Round half up to 2 decimals (3.934 -> 3.93) */
export const round2 = (n: number): number =>
  Math.round((n + Number.EPSILON) * 100) / 100;

export interface GradedItem {
  gradePoint: number;
  credits: number;
  creditsEarned: number;
}

export interface GpaTotals {
  qualityPoints: number;
  creditsAttempted: number;
  creditsEarned: number;
  gpa: number;
}

/**
 * Credit-weighted GPA: sum(gradePoint * credits) / sum(credits).
 * Matches the sample: (3.88+4+3.91+3.88+4)*3 / 15 = 3.934 -> 3.93
 */
export function computeTotals(items: GradedItem[]): GpaTotals {
  const qualityPoints = items.reduce((s, i) => s + i.gradePoint * i.credits, 0);
  const creditsAttempted = items.reduce((s, i) => s + i.credits, 0);
  const creditsEarned = items.reduce((s, i) => s + i.creditsEarned, 0);
  return {
    qualityPoints,
    creditsAttempted,
    creditsEarned,
    gpa: creditsAttempted > 0 ? round2(qualityPoints / creditsAttempted) : 0,
  };
}

/**
 * Standing policy. ADJUST to your AcademicStanding enum values/thresholds.
 */
export function deriveStanding(cgpa: number): AcademicStanding {
  if (cgpa < 2.0) return "PROBATION" as AcademicStanding;
  return AcademicStanding.GOOD_STANDING;
}
