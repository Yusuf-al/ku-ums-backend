// courseResult.interface.ts
import { AssessmentSection } from "../../../generated/prisma/client";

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
  /** Teacher edits; null removes a saved override. Omitted students keep theirs. */
  attendanceOverrides?: IStudentMarkInput[];
  /** Out of 60; null clears a saved mark. Omitted students keep theirs. */
  finalExamMarks?: IStudentMarkInput[];
}

export interface IStudentMarkInput {
  studentId: string;
  marks: number | null;
}

export interface IFinalizeCourseResultInput {
  studentIds?: string[];
}

export interface IAttendanceBreakdown {
  totalCounted: number; // sessions counted in denominator
  attended: number;
  percentage: number; // 0-100, 2dp (display only; bracket uses unrounded value)
  autoMarks: number; // 0-10, from the attendance percentage
  overrideMarks: number | null; // 0-10, set by a teacher
  marks: number; // the one that counts: override, otherwise auto
  overriddenBy: string | null; // teacher name
  overriddenAt: Date | null;
}

export interface IAssessmentItem {
  componentId: string;
  name: string;
  type: string;
  section: AssessmentSection | null; // null = legacy component, not counted
  obtained: number | null; // raw mark; null = not entered
  maxMarks: number;
  scaledMarks: number; // raw mark scaled to 30
  selected: boolean; // best score of its section
}

export interface ISectionScore {
  section: AssessmentSection;
  componentId: string | null; // null = no mark in this section
  scaledMarks: number; // 0-30
}

export interface IComputedCourseResult {
  studentId: string;
  studentUID: string;
  studentName: string;
  enrollmentId: string;
  offeredCourseId: string;

  finalExamMarks: number | null; // out of 60; null = not entered
  attendance: IAttendanceBreakdown; // out of 10
  assessmentMarks: number; // out of 30, average of the two section scores
  sectionScores: ISectionScore[];
  assessments: IAssessmentItem[];

  totalMarks: number; // out of 100
  letterGrade: string;
  gradePoint: number;
  creditsEarned: number;

  isFinalized: boolean;
  returnRemarks: string | null; // set when discipline staff sent it back
  warnings: string[];
}

export interface IGenerateCourseResultSummary {
  offeredCourseId: string;
  offeredCourse: {
    id: string;
    courseCode: string;
    courseTitle: string;
    termName: string;
    credit: number;
  };
  /** Grade rules, so the client can recalculate live without its own copy */
  grading: {
    scale: ReadonlyArray<{ min: number; letter: string; point: number }>;
    passMinGradePoint: number;
  };
  dryRun: boolean;
  processed: number;
  persisted: number;
  finalized: number;
  skippedFinalized: string[]; // studentIds
  skippedNoEnrollment: string[]; // studentIds
  courseWarnings: string[]; // set-up problems that affect every student
  results: IComputedCourseResult[];
}
