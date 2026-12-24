/**
 * Greedy routine builder: hardest courses first, each one placed in the best
 * slot that passes every rule. It never moves an existing session.
 */
import { randomUUID } from "crypto";

import {
  findSharedSession,
  getClashError,
  getRoomError,
  ISlot,
} from "./examSchedule.rules";
import { toInstant } from "./examSchedule.utils";
import {
  IExamCourse,
  IExamRoomInfo,
  IExamShift,
  IPlannedSession,
} from "../modules/exam/examSchedule.interface";

interface IBuildInput {
  courses: IExamCourse[];
  rooms: IExamRoomInfo[];
  dates: string[];
  shifts: IExamShift[];
  sessions: IPlannedSession[];
}

export const buildRoutine = ({
  courses,
  rooms,
  dates,
  shifts,
  sessions,
}: IBuildInput) => {
  const planned = [...sessions];
  const created: IPlannedSession[] = [];
  const added: { sessionId: string; course: IExamCourse }[] = [];
  const unscheduled: { course: IExamCourse; reason: string }[] = [];

  const slots: ISlot[] = dates.flatMap((date) =>
    shifts.map((shift) => ({
      date,
      start: toInstant(date, shift.startTime),
      end: toInstant(date, shift.endTime),
    })),
  );

  // Smallest room first, so large halls stay free for large courses
  const roomsBySize = [...rooms].sort((a, b) => a.capacity - b.capacity);
  const largest = roomsBySize.at(-1)?.capacity ?? 0;

  const queue = [...courses].sort(
    (a, b) =>
      b.studentIds.size - a.studentIds.size ||
      a.courseCode.localeCompare(b.courseCode),
  );

  // How many exams this course's students already have on a date
  const sameDayLoad = (course: IExamCourse, date: string) => {
    let load = 0;
    for (const session of planned) {
      if (session.date !== date) continue;
      for (const other of session.courses) {
        for (const id of course.studentIds) {
          if (other.studentIds.has(id)) load++;
        }
      }
    }
    return load;
  };

  for (const course of queue) {
    if (course.studentIds.size > largest) {
      unscheduled.push({
        course,
        reason: `${course.studentIds.size} students do not fit in the largest room (${largest} seats)`,
      });
      continue;
    }

    const loadByDate = new Map(
      dates.map((date) => [date, sameDayLoad(course, date)]),
    );
    // Stable sort: spread students' exams across days, then earliest first
    const ordered = [...slots].sort(
      (a, b) => loadByDate.get(a.date)! - loadByDate.get(b.date)!,
    );

    let placed = false;

    for (const slot of ordered) {
      if (getClashError([course], slot, planned)) continue;

      // Fill a room that is already open in this slot before opening another
      const open = (room: IExamRoomInfo) =>
        findSharedSession(room.id, slot, planned) ? 0 : 1;

      const room = [...roomsBySize]
        .sort((a, b) => open(a) - open(b))
        .find((r) => {
          const shared = findSharedSession(r.id, slot, planned);
          // Never add to a session students can already see
          if (shared?.isPublished) return false;
          return !getRoomError(r, [course], slot, planned);
        });

      if (!room) continue;

      const shared = findSharedSession(room.id, slot, planned);

      if (shared) {
        const index = planned.indexOf(shared);
        const updated = { ...shared, courses: [...shared.courses, course] };
        planned[index] = updated;

        const createdIndex = created.indexOf(shared);
        if (createdIndex >= 0) created[createdIndex] = updated;
        else added.push({ sessionId: shared.id, course });
      } else {
        const session: IPlannedSession = {
          id: randomUUID(),
          roomId: room.id,
          ...slot,
          isPublished: false,
          courses: [course],
        };
        planned.push(session);
        created.push(session);
      }

      placed = true;
      break;
    }

    if (!placed) {
      unscheduled.push({
        course,
        reason: "No date, shift and room satisfies every rule",
      });
    }
  }

  return { created, added, unscheduled };
};
