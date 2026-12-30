import {
  PreviousExamType,
  ProfileStatus,
} from "../../../generated/prisma/client";

export interface IStudentProfile {
  userId: string;
  fatherName: string;
  motherName: string;
  district: string;
  upazilla: string;
  address?: string | null;
  discipline: string;
  dateOfBirth: Date;
  admissionDate: Date;
  admissionSession: string;
  pastAcademicProfile?: IStudentPastAcademicProfile[] | [];
  /** The password set in step 1 of the form, only for the welcome email */
  initialPassword?: string;
}

export interface IUpdateStudentProfile {
  fatherName?: string;
  motherName?: string;
  district?: string;
  upazilla?: string;
  address?: string | null;
  dateOfBirth?: Date;
  admissionDate?: Date;
}

export interface IStudentPastAcademicProfile {
  examName: PreviousExamType;
  passingYear: number;
  gpa: number;
  board?: string | null;
}

export interface IUpdateStudentPastAcademicProfile {
  examName?: PreviousExamType;
  passingYear?: number;
  gpa?: number;
  board?: string | null;
}

export interface IStudentQuery {
  searchTerm?: string;
  name?: string;
  studentId?: string;
  district?: string;
  upazilla?: string;
  discipline?: string;
  admissionSession?: string;
  academicYear?: string;
  academicTerm?: string;
  status?: ProfileStatus;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

/** ACTIVE = unblock */
export interface IUpdateStudentStatus {
  status: typeof ProfileStatus.ACTIVE | typeof ProfileStatus.BLOCKED;
}
