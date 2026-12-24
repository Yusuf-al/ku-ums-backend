/**
 * Every scheduling rule lives here, as pure functions over data already loaded.
 * Manual create, auto-generate and publish all call these, so they cannot drift.
 * Each function returns null when the rule passes, or the reason it failed.
 */

import { AcademicCalendarDayType } from "../../generated/prisma/client";
import {
  EXAM_WEEKEND_DAYS,
  MAX_DISCIPLINES_PER_SESSION,
} from "./examSchedule.constant";
import {
  IExamCourse,
  IExamRoomInfo,
  IPlannedSession,
} from "../modules/exam/examSchedule.interface";
import { isOverlapping, toClock, toDateColumn } from "./examSchedule.utils";

export interface ISlot {
  date: string;
  start: Date;
  end: Date;
}

export interface ICalendar {
  termStart: string;
  termEnd: string;
  days: Map<string, { type: AcademicCalendarDayType; isActive: boolean }>;
}

export const getCalendarError = (calendar: ICalendar, date: string) => {
  if (date < calendar.termStart || date > calendar.termEnd) {
    return `${date} is outside the academic term (${calendar.termStart} to ${calendar.termEnd})`;
  }

  if (EXAM_WEEKEND_DAYS.includes(toDateColumn(date).getUTCDay())) {
    return `${date} is a weekend`;
  }

  const day = calendar.days.get(date);

  if (day?.isActive) {
    if (day.type === "HOLIDAY") return `${date} is a holiday`;
    if (day.type === "BLOCKED") return `${date} is blocked in the calendar`;
    if (day.type === "NON_EXAM_DAY") return `${date} is a non-exam day`;
    return null;
  }

  return `${date} is not marked as an exam day in the academic calendar`;
};

const hasCommonStudent = (a: IExamCourse, b: IExamCourse) => {
  const [small, large] =
    a.studentIds.size < b.studentIds.size
      ? [a.studentIds, b.studentIds]
      : [b.studentIds, a.studentIds];

  for (const id of small) if (large.has(id)) return true;
  return false;
};

// Compulsory courses of one discipline, year and term share the same class,
// even before every student has registered.
const isSameCohort = (a: IExamCourse, b: IExamCourse) =>
  a.isCompulsory &&
  b.isCompulsory &&
  a.disciplineId === b.disciplineId &&
  a.academicYear === b.academicYear &&
  a.academicTerm === b.academicTerm;

/** Student and cohort clashes across every room. */
export const getClashError = (
  courses: IExamCourse[],
  slot: ISlot,
  sessions: IPlannedSession[],
) => {
  const busy = sessions
    .filter((s) => s.date === slot.date && isOverlapping(s, slot))
    .flatMap((s) => s.courses);

  for (const [index, course] of courses.entries()) {
    // Also compare the courses being placed with each other
    for (const other of [...busy, ...courses.slice(index + 1)]) {
      const pair = `${course.disciplineCode} ${course.courseCode} and ${other.disciplineCode} ${other.courseCode}`;

      if (course.id === other.id) {
        return `${course.courseCode} already has an exam at this time`;
      }
      if (hasCommonStudent(course, other)) {
        return `Student clash: ${pair} have students in common`;
      }
      if (isSameCohort(course, other)) {
        return `Group clash: ${pair} are compulsory for the same class`;
      }
    }
  }

  return null;
};

/** The session in this room with exactly the same shift, if any. */
export const findSharedSession = (
  roomId: string,
  slot: ISlot,
  sessions: IPlannedSession[],
) =>
  sessions.find(
    (s) =>
      s.roomId === roomId &&
      s.date === slot.date &&
      s.start.getTime() === slot.start.getTime() &&
      s.end.getTime() === slot.end.getTime(),
  );

/** Room overlap, discipline limit and combined capacity. */
export const getRoomError = (
  room: IExamRoomInfo,
  courses: IExamCourse[],
  slot: ISlot,
  sessions: IPlannedSession[],
) => {
  const name = `Room ${room.buildingNumber}-${room.roomNumber}`;

  if (!room.isActive) return `${name} is not active`;

  const shared = findSharedSession(room.id, slot, sessions);

  // Only an identical shift is sharing. A partial overlap is a double booking.
  const partial = sessions.find(
    (s) =>
      s !== shared &&
      s.roomId === room.id &&
      s.date === slot.date &&
      isOverlapping(s, slot),
  );

  if (partial) {
    return `${name} is already booked ${toClock(partial.start)}-${toClock(partial.end)}. To share it, use exactly the same start and end time`;
  }

  const seated = [...(shared?.courses ?? []), ...courses];
  const disciplines = new Set(seated.map((c) => c.disciplineId));

  if (disciplines.size > MAX_DISCIPLINES_PER_SESSION) {
    return `${name} already has ${MAX_DISCIPLINES_PER_SESSION} disciplines in this slot`;
  }

  const students = new Set(seated.flatMap((c) => [...c.studentIds]));

  if (students.size > room.capacity) {
    return `${name} seats ${room.capacity}, but ${students.size} students would be assigned`;
  }

  return null;
};
