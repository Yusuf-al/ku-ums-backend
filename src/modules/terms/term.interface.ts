import { TermStatus } from "../../../generated/prisma/client";

export interface ICreateTerm {
  year: string;
  termNo: string;
  academicSession: string;
  name: string;
  startDate: Date | string;
  endDate?: Date | string | null;
  registrationStart?: Date | string | null;
  registrationEnd?: Date | string | null;
  status?: TermStatus;
  isCurrent?: boolean;
}

export interface IUpdateTerm {
  year?: string;
  termNo?: string;
  academicSession?: string;
  name?: string;
  startDate?: Date | string;
  endDate?: Date | string | null;
  registrationStart?: Date | string | null;
  registrationEnd?: Date | string | null;
  status?: TermStatus;
  isCurrent?: boolean;
}

export interface ITermRegistrationPayload {
  studentId: string;
  academicTermId: string;
  academicSession?: string;
  academicYear: string;
  academicRegTerm: string;
  courses: {
    id: string;
    name?: string;
    credit?: number;
  }[];
  remarks?: string;
}

export interface ITermRegistrationQuery {
  searchTerm?: string;
  name?: string;
  studentId?: string;
  academicYear?: string;
  academicTerm?: string;
  disciplineId?: string;
  status?: string;
  page?: number | string;
  limit?: number | string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}
