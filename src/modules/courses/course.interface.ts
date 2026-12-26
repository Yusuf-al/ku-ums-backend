import { CourseStatus } from "../../../generated/prisma/client";

export interface ICourse {
  courseCode: string;
  title: string;
  description?: string | null;
  credit: number;
  disciplineId: string;
  isOffered?: boolean;
  status?: CourseStatus;
}

export interface IUpdateCourse {
  courseCode?: string;
  title?: string;
  description?: string | null;
  credit?: number;
  disciplineId: string;
  isOffered?: Boolean;
  status?: CourseStatus;
}

export interface IOfferedCourseFilters {
  academicYear?: string;
  academicTerm?: string;
  disciplineId?: string;
  termId?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface IAssignTeachersPayload {
  teacherIds: string[];
  /** Optional: must be one of teacherIds */
  leadInstructorId?: string;
}

export interface ICourseQuery {
  search?: string;
  discipline?: string;
  credit?: string;
  type?: string;
  status?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}
