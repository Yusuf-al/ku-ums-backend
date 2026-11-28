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
