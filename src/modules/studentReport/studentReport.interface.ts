import { AssessmentSection } from "../../../generated/prisma/client";
import { IAssessmentItem } from "../result/result.interface";
import {
  IReviewFilterOptions,
  IReviewQuery,
} from "../resultReview/resultReview.interface";

/** The same three steps as the attendance colours in the frontend */
export type ReportLevel = "LOW" | "WARNING" | "GOOD";

/** NO_DATA: no class was held and no assessment was marked yet */
export type StudentReportStatus = "AT_RISK" | "WATCH" | "ON_TRACK" | "NO_DATA";

/** Everything is null until there is something to judge */
export interface IReportAttendance {
  attended: number;
  totalClasses: number;
  percentage: number | null;
  marks: number | null; // out of 10; for a whole student the average per course
  level: ReportLevel | null;
}

export interface IReportSection {
  section: AssessmentSection;
  isAssessed: boolean; // somebody in the course has a mark in it
  marks: number | null; // the best one, out of 30; null = this student has none
}

export interface IReportAssessment {
  sections: IReportSection[];
  marks: number | null; // out of 30, over the sections assessed so far
  level: ReportLevel | null;
  items: IAssessmentItem[];
}

export interface IReportCourse {
  offeredCourseId: string;
  courseCode: string;
  title: string;
  attendance: IReportAttendance;
  assessment: IReportAssessment;
}

export interface IReportStudent {
  id: string;
  studentId: string;
  name: string;
  profileImage: string;
  academicYear: string | null;
  academicTerm: string | null;
  admissionSession: string | null;
  courses: IReportCourse[];
  attendance: IReportAttendance;
  assessment: Pick<IReportAssessment, "marks" | "level">;
  status: StudentReportStatus;
  lastNotifiedAt: Date | null;
}

/** `status`: a StudentReportStatus, LOW_ATTENDANCE or WEAK_ASSESSMENT */
export type IStudentReportQuery = IReviewQuery;

export type IReportCounts = Record<
  | "ALL"
  | "AT_RISK"
  | "LOW_ATTENDANCE"
  | "WEAK_ASSESSMENT"
  | "WATCH"
  | "ON_TRACK"
  | "NO_DATA",
  number
>;

export interface IStudentReport {
  /** null = no term is running, so there is nothing to report */
  term: { id: string; name: string; academicSession: string } | null;
  statusCounts: IReportCounts;
  filterOptions: IReviewFilterOptions;
  students: IReportStudent[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export type StudentAlertTopic = "ATTENDANCE" | "ASSESSMENT" | "OVERALL_STUDY";

export interface INotifyStudent {
  topic: StudentAlertTopic;
  message: string;
}
