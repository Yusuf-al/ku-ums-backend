import {
  AssessmentSection,
  AssessmentType,
  AssignmentStatus,
  DesignationType,
  EmploymentStatus,
} from "../../../generated/prisma/client";

export interface ICreateTeacher {
  userId: string;

  fatherName: string;
  motherName: string;

  district: string;
  upazilla: string;
  address?: string;

  designation?: DesignationType;

  dateOfBirth: string | Date;
  joiningDate?: string | Date;

  schoolId: string;
  disciplineId: string;

  officeLocation?: string;
  /** The password set in step 1 of the form, only for the welcome email */
  initialPassword?: string;
}

export interface IUpdateTeacher {
  fatherName?: string;
  motherName?: string;

  district?: string;
  upazilla?: string;
  address?: string;

  designation?: DesignationType;

  dateOfBirth?: string | Date;
  joiningDate?: string | Date;

  schoolId?: string;
  disciplineId?: string;

  officeLocation?: string;
  employmentStatus?: EmploymentStatus;
}

export interface ITeacherQuery {
  searchTerm?: string;
  name?: string;
  designation?: DesignationType;
  school?: string;
  discipline?: string;
  status?: EmploymentStatus;

  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface ICreateCourseAssessment {
  name: string;
  type: AssessmentType;
  maxMarks: number;
  section?: AssessmentSection | null;
  isRequired?: boolean;
  displayOrder?: number;
  status?: AssignmentStatus;
}

export interface ITeacherStudentQuery {
  page?: number;
  limit?: number;
  courseId?: string;
}
