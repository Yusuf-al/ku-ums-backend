import {
  AssessmentType,
  AssignmentStatus,
} from "../../../generated/prisma/client";

export interface IUpdateCourseAssessment {
  name?: string;
  type?: AssessmentType;
  maxMarks?: number;
  weightPercentage?: number;
  isRequired?: boolean;
  displayOrder?: number;
  status?: AssignmentStatus;
}

export interface IMarkInput {
  studentId: string;
  marksObtained?: number | null;
  remarks?: string | null;
}
