import {
  AssessmentSection,
  AssessmentType,
  AssignmentStatus,
} from "../../../generated/prisma/client";

export interface IUpdateCourseAssessment {
  name?: string;
  type?: AssessmentType;
  maxMarks?: number;
  section?: AssessmentSection | null;
  isRequired?: boolean;
  displayOrder?: number;
  status?: AssignmentStatus;
}

export interface IMarkInput {
  studentId: string;
  marksObtained?: number | null;
  remarks?: string | null;
}
