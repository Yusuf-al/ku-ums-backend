// courseResult.interface.ts

export interface IAuthUser {
  id: string; // user id
  role: "SUPER_ADMIN" | "ADMIN" | "TEACHER" | "STUDENT" | string;
  teacherId?: string | null;
  studentId?: string | null;
}

export interface IGenerateCourseResultInput {
  /** Limit generation to specific students; omit for all registered students. */
  studentIds?: string[];
  /** Compute only, persist nothing. */
  dryRun?: boolean;
  /** Mark results as finalized (skips students with missing final exam marks). */
  finalize?: boolean;
  /** Allow recalculating results that are already finalized. */
  overwriteFinalized?: boolean;
}

export interface IFinalizeCourseResultInput {
  studentIds?: string[];
}

export interface IAttendanceBreakdown {
  totalCounted: number; // sessions counted in denominator
  attended: number;
  percentage: number; // 0-100, 2dp (display only; bracket uses unrounded value)
  marks: number; // 0-10
}

export interface IOtherAssessmentItem {
  componentId: string;
  name: string;
  type: string;
  obtained: number;
  maxMarks: number;
  percentage: number; // 0-100
  selected: boolean; // part of best-two
}

export interface IComputedCourseResult {
  studentId: string;
  studentUID: string;
  studentName: string;
  enrollmentId: string;
  offeredCourseId: string;

  finalExamMarks: number; // out of 60
  attendance: IAttendanceBreakdown; // out of 10
  otherAssessmentMarks: number; // out of 30
  otherAssessments: IOtherAssessmentItem[];

  totalMarks: number; // out of 100
  letterGrade: string;
  gradePoint: number;
  creditsEarned: number;

  isFinalized: boolean;
  warnings: string[];
}

export interface IGenerateCourseResultSummary {
  offeredCourseId: string;
  offeredCourse: {
    id: string;
    courseCode: string;
    courseTitle: string;
    termName: string;
  };
  dryRun: boolean;
  processed: number;
  persisted: number;
  finalized: number;
  skippedFinalized: string[]; // studentIds
  skippedNoEnrollment: string[]; // studentIds
  results: IComputedCourseResult[];
}
