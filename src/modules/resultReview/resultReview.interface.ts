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

/** Whom staff contact when a mark has to be checked or changed */
export interface IReviewTeacher {
  id: string;
  name: string;
  email: string;
  phone: string;
  isLeadInstructor: boolean;
}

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
  teachers: IReviewTeacher[]; // lead first; empty once the term is completed
}

export interface IReviewStudent {
  enrollmentId: string;
  studentId: string;
  name: string;
  academicYear: string | null;
  academicTerm: string | null;
  admissionSession: string | null;
  reviewStatus: ResultReviewStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  remarks: string | null;
  blockers: string[]; // why the student cannot be approved yet
  courses: IReviewCourse[];
  termGpa: number | null; // provisional; null until every course is finalized
  matchedCourseCodes: string[]; // courses the search or course filter found
}

/** What a list needs for the filters; the student report uses them too */
export interface IFilterableStudent extends Pick<
  IReviewStudent,
  "studentId" | "name" | "academicYear" | "academicTerm" | "admissionSession"
> {
  courses: Pick<IReviewCourse, "courseCode" | "title">[];
}

export interface IReviewQuery {
  searchTerm?: string; // student name or ID, course code or title
  academicYear?: string;
  academicTerm?: string;
  admissionSession?: string;
  courseCode?: string;
  status?: string; // a ResultReviewStatus, or READY = can be approved now
  page?: string;
  limit?: string; // without it every student is returned
}

export interface IReviewFilterOptions {
  academicYears: string[];
  academicTerms: string[];
  admissionSessions: string[];
  courses: { courseCode: string; title: string }[];
}

export type IReviewStatusCounts = Record<
  "ALL" | "READY" | ResultReviewStatus,
  number
>;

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
