// Exam dates and clock times are entered and shown in university local time.

import {
  OfferedCourseStatus,
  RoomStatus,
  RoomType,
  TermRegistrationStatus,
} from "../../generated/prisma/client";

// Bangladesh has no daylight saving, so a fixed offset is safe.
export const EXAM_TIME_ZONE = "Asia/Dhaka";
export const EXAM_UTC_OFFSET = "+06:00";

// JavaScript weekday numbers: 5 = Friday, 6 = Saturday
export const EXAM_WEEKEND_DAYS: number[] = [5, 6];

export const MAX_DISCIPLINES_PER_SESSION = 3;

// Which classrooms can hold an exam. OCCUPIED is only a present-moment state.
export const EXAM_ROOM_TYPES: RoomType[] = [
  RoomType.CLASSROOM,
  RoomType.SEMINAR_ROOM,
  RoomType.AUDITORIUM,
];

export const UNUSABLE_ROOM_STATUSES: RoomStatus[] = [
  RoomStatus.UNDER_MAINTENANCE,
  RoomStatus.UNAVAILABLE,
];

export const DEFAULT_EXAM_SHIFTS = [
  { startTime: "10:00", endTime: "13:00" },
  { startTime: "14:00", endTime: "17:00" },
];

// Registrations that count as "enrolled" for clash, capacity and routine checks.
// PENDING is included because the other modules do not require APPROVED yet.
export const ENROLLED_REGISTRATION_STATUSES: TermRegistrationStatus[] = [
  TermRegistrationStatus.PENDING,
  TermRegistrationStatus.APPROVED,
];

export const EXAMINABLE_COURSE_STATUSES: OfferedCourseStatus[] = [
  OfferedCourseStatus.OPEN,
  OfferedCourseStatus.IN_PROGRESS,
  OfferedCourseStatus.COMPLETED,
];

export const EXAM_TRANSACTION_OPTIONS = {
  maxWait: 10_000,
  timeout: 30_000,
};
