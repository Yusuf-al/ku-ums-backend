export type AttendanceMarkScale = ReadonlyArray<{
  minPercentage: number;
  marks: number;
}>;

/** Default scale, highest bracket first. Lower bound is inclusive. */
export const DEFAULT_ATTENDANCE_MARK_SCALE: AttendanceMarkScale = [
  { minPercentage: 90, marks: 10 },
  { minPercentage: 85, marks: 8 },
  { minPercentage: 80, marks: 7 },
  { minPercentage: 75, marks: 5 },
  { minPercentage: 0, marks: 0 },
];

/** Pure helper: takes the UNROUNDED percentage so 84.99% -> 7, exactly 85% -> 8. */
export const calculateAttendanceMarks = (
  percentage: number,
  scale: AttendanceMarkScale = DEFAULT_ATTENDANCE_MARK_SCALE,
): number => {
  const sorted = [...scale].sort((a, b) => b.minPercentage - a.minPercentage);
  return sorted.find((b) => percentage >= b.minPercentage)?.marks ?? 0;
};

export const WEIGHTS = {
  FINAL_EXAM: 60,
  ATTENDANCE: 10,
  ASSESSMENT: 30,
} as const;

/** Machine flags added to a result row's `warnings` */
export const RESULT_FLAGS = {
  MISSING_FINAL_EXAM: "MISSING_FINAL_EXAM",
  MISSING_SECTION_MARK: "MISSING_SECTION_MARK",
  UNASSIGNED_SECTION: "UNASSIGNED_SECTION",
  ALREADY_FINALIZED: "ALREADY_FINALIZED",
} as const;

/** A row with any of these stays in draft */
export const FINALIZE_BLOCKERS: ReadonlyArray<string> = [
  RESULT_FLAGS.MISSING_FINAL_EXAM,
  RESULT_FLAGS.UNASSIGNED_SECTION,
];

export const ATTENDANCE_BRACKETS: ReadonlyArray<{
  min: number;
  marks: number;
}> = [
  { min: 90, marks: 10 },
  { min: 85, marks: 8 },
  { min: 80, marks: 7 },
  { min: 75, marks: 5 },
  { min: 0, marks: 0 },
];

export const ATTENDED_STATUSES = ["PRESENT", "LATE"] as const;
export const EXCLUDED_FROM_DENOMINATOR = ["NOT_MARKED", "EXCUSED"] as const;

/** 4.00-scale grading (adjust to your university's official scale). */
export const GRADE_SCALE: ReadonlyArray<{
  min: number;
  letter: string;
  point: number;
}> = [
  { min: 80, letter: "A+", point: 4.0 },
  { min: 75, letter: "A", point: 3.75 },
  { min: 70, letter: "A-", point: 3.5 },
  { min: 65, letter: "B+", point: 3.25 },
  { min: 60, letter: "B", point: 3.0 },
  { min: 55, letter: "B-", point: 2.75 },
  { min: 50, letter: "C+", point: 2.5 },
  { min: 45, letter: "C", point: 2.25 },
  { min: 40, letter: "D", point: 2.0 },
  { min: 0, letter: "F", point: 0.0 },
];

export const PASS_MIN_GRADE_POINT = 2.0; // 'D' and above earns credits
