import { AttendanceStatus } from "../../../generated/prisma/client";

export interface AttendanceInputItem {
  studentId: string;
  status: AttendanceStatus;
  remarks?: string | null;
}

export interface MarkAttendancePayload {
  offeredCourseId: string;
  /** Optional: only needed if the course has more than one class today */
  classScheduleId?: string;
  attendances: AttendanceInputItem[];
}
