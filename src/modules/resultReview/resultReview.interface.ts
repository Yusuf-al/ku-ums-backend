import {
  DisciplineResultStatus,
  ResultReviewStatus,
  UserRole,
} from "../../../generated/prisma/client";

export interface IReviewer {
  userId: string;
  role: UserRole;
  disciplineId?: string; // staff only, from the database via auth()
}

/** IN_REVIEW is derived: staff have not handed the discipline over yet */
export type DisciplineReviewStatus = "IN_REVIEW" | DisciplineResultStatus;

export interface IReviewCourse {
  resultId: string | null; // null = the teacher has not started this result
  courseCode: string;
  title: string;
  credits: number;
  finalExamMarks: number | null; // out of 60
  attendanceMarks: number | null; // out of 10
  assessmentMarks: number | null; // out of 30
  totalMarks: number | null;
  letterGrade: string | null;
  gradePoint: number | null;
  isFinalized: boolean;
  returnRemarks: string | null;
}

export interface IReviewStudent {
  enrollmentId: string;
  studentId: string;
  name: string;
  academicYear: string | null;
  academicTerm: string | null;
  reviewStatus: ResultReviewStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  remarks: string | null;
  blockers: string[]; // why the student cannot be approved yet
  courses: IReviewCourse[];
  termGpa: number | null; // provisional; null until every course is finalized
}

export interface IDisciplineProgress {
  discipline: { id: string; name: string; code: string };
  status: DisciplineReviewStatus;
  total: number;
  approved: number;
  returned: number;
  submittedBy: string | null;
  submittedAt: Date | null;
  remarks: string | null; // from the super admin, when returned
}
