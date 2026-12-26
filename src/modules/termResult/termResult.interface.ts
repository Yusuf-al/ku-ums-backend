export type ResultStatus = "DRAFT" | "PUBLISHED";

export interface AssessmentMarkDTO {
  id: string;
  componentId: string;
  name: string;
  type: string;
  maxMarks: number;
  section: string | null;
  isRequired: boolean;
  displayOrder: number;
  marksObtained: number | null;
  remarks: string | null;
  evaluatedAt: Date | null;
}

export interface CourseResultDTO {
  id: string;
  offeredCourseId: string | null; // null once the term is completed
  courseCode: string;
  title: string;
  credits: number;
  finalExamMarks: number | null; // out of 60; null = not entered
  attendanceMarks: number | null; // out of 10; null = result not generated yet
  totalMarks: number | null;
  gradePoint: number | null;
  letterGrade: string | null;
  creditsEarned: number | null;
  isFinalized: boolean;
  finalizedAt: Date | null;
  assessments?: AssessmentMarkDTO[]; // only with ?includeAssessments=true
}

export interface TermSummaryDTO {
  termGpa: number | null; // null never happens when PUBLISHED
  cumulativeGpa: number | null; // null in DRAFT view
  creditsAttempted: number | null;
  creditsEarned: number | null;
  resultPublishedAt: Date | null; // null in DRAFT view
}

export interface StudentTermResultDTO {
  status: ResultStatus;
  isProvisional: boolean;
  term: {
    id: string;
    name: string;
    year: string;
    termNo: string;
    academicSession: string;
  };
  courses: CourseResultDTO[];
  summary: TermSummaryDTO;
}

export interface TermHistoryItemDTO {
  termId: string;
  termName: string;
  year: string;
  termNo: string;
  termGpa: number;
  cumulativeGpa: number;
  creditsAttempted: number;
  creditsEarned: number;
  resultPublishedAt: Date | null;
}

export interface CumulativeResultDTO {
  cumulativeGpa: number;
  totalCreditsAttempted: number;
  totalCreditsEarned: number;
  academicStanding: string;
  terms: TermHistoryItemDTO[];
}

export interface PublishTermResultsOutput {
  termId: string;
  publishedEnrollments: number;
  publishedAt: Date;
}
