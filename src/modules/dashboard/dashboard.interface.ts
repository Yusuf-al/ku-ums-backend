import { IReportCounts } from "../studentReport/studentReport.interface";

/** null = no term is running */
export type IDashboardTerm = {
  id: string;
  name: string;
  academicSession: string;
} | null;

/** STAFF: everything is about their own discipline */
export interface IStaffDashboard {
  discipline: { name: string };
  term: IDashboardTerm;
  totals: {
    teachers: number;
    students: number;
    offeredCourses: number;
    pendingRegistrations: number;
  };
  attention: {
    lowAttendance: number; // below 75% in at least one course
    openChangeRequests: number;
    resultsToReview: number; // can be approved now
  };
  studentStatus: Pick<
    IReportCounts,
    "AT_RISK" | "WATCH" | "ON_TRACK" | "NO_DATA"
  >;
}

export interface ISuperAdminDashboard {
  term: IDashboardTerm;
  totals: {
    students: number;
    teachers: number;
    staff: number;
    offeredCourses: number;
  };
  studentsByDiscipline: {
    id: string;
    name: string;
    students: number;
  }[];
  registrations: { PENDING: number; APPROVED: number; REJECTED: number };
  /** Only disciplines with attendance in the current term. Percent, 1 decimal */
  attendanceByDiscipline: {
    id: string;
    name: string;
    percentage: number;
  }[];
  /** Terms with published results, oldest first */
  gpaByTerm: {
    termId: string;
    name: string;
    academicSession: string;
    averageGpa: number;
    students: number;
  }[];
  waiting: {
    announcements: number;
    resultSubmissions: { waiting: number; total: number }; // disciplines
    busPhones: number;
  };
}
