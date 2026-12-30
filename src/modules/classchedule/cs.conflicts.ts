import { Prisma, WeekDay } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { isTimeOverlapping } from "../../utils/convertTime";
import { assertTermAllows, lockTerm } from "../../utils/termLifecycle";

type Tx = Prisma.TransactionClient;

/** One weekly class: `start` and `end` are minutes from midnight */
export interface IScheduleSlot {
  day: WeekDay;
  classroomId: string;
  roomNo: string;
  start: number;
  end: number;
}

export interface IScheduledCourse {
  id: string;
  termId: string;
  instructorIds: string[];
}

/** The default of 5 seconds is too short when the database is far from the server */
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

const dayName = (day: WeekDay) => day.charAt(0) + day.slice(1).toLowerCase();

/**
 * Runs a transaction that changes class schedules. A lost database connection is
 * tried once more: nothing of the first try was saved, and the checks run again.
 */
export const runScheduleTransaction = async <T>(
  work: (tx: Tx) => Promise<T>,
): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(work, TX_OPTIONS);
    } catch (error) {
      if (error instanceof AppError) throw error;

      const isConnectionLost =
        /conn(ection)? (crashed|terminated|closed)|terminating connection|ECONNRESET|P1017/i.test(
          `${(error as { code?: string }).code} ${String(error)}`,
        );
      if (isConnectionLost && attempt === 1) continue;

      // P2028: the transaction ran out of time and was rolled back
      if (isConnectionLost || (error as { code?: string }).code === "P2028") {
        console.error("Class schedule transaction failed", error);
        throw new AppError(
          503,
          "The database is responding slowly, so the class schedule was not saved. Please try again",
        );
      }
      throw error;
    }
  }
};

/**
 * Checks that the room, the course and its teachers are free, and keeps them free
 * until the transaction ends. Two requests for the same room and day wait for each
 * other, so the second one sees the class of the first. Requests for other rooms
 * do not wait.
 */
export const reserveSlots = async (
  tx: Tx,
  course: IScheduledCourse,
  slots: IScheduleSlot[],
  ignoreScheduleId?: string,
) => {
  const term = await lockTerm(tx, course.termId, "SHARE");
  assertTermAllows(term, "SCHEDULE_CLASS");

  const keys = slots.flatMap(({ day, classroomId }) =>
    [classroomId, course.id, ...course.instructorIds].map(
      (id) => `class-schedule:${day}:${id}`,
    ),
  );
  // Always in the same order, so two requests cannot wait for each other forever
  await tx.$executeRaw`
    SELECT pg_advisory_xact_lock(k.key)
    FROM (
      SELECT DISTINCT hashtextextended(name, 0) AS key
      FROM unnest(${keys}::text[]) AS name
      ORDER BY key
    ) AS k`;

  const existing = await tx.classSchedule.findMany({
    where: {
      isActive: true,
      day: { in: slots.map((slot) => slot.day) },
      ...(ignoreScheduleId && { id: { not: ignoreScheduleId } }),
      OR: [
        { classroomId: { in: slots.map((slot) => slot.classroomId) } },
        { offeredCourseId: course.id },
        { offeredCourse: { instructorIds: { hasSome: course.instructorIds } } },
      ],
    },
    select: {
      offeredCourseId: true,
      classroomId: true,
      day: true,
      startTime: true,
      endTime: true,
      offeredCourse: {
        select: {
          instructorIds: true,
          course: { select: { courseCode: true } },
        },
      },
    },
  });

  for (const slot of slots) {
    const sameDay = existing.filter((item) => item.day === slot.day);
    const overlapping = sameDay.filter((item) =>
      isTimeOverlapping(item.startTime, item.endTime, slot.start, slot.end),
    );
    const when = (item: (typeof existing)[number]) =>
      `${dayName(slot.day)} from ${item.startTime} to ${item.endTime}`;

    const roomClass = overlapping.find(
      (item) => item.classroomId === slot.classroomId,
    );
    if (roomClass) {
      throw AppError.conflict(
        `Room ${slot.roomNo} is already booked on ${when(roomClass)} for ${roomClass.offeredCourse.course.courseCode}. Choose another room or time`,
      );
    }

    // A course can have only one class per day
    const courseClass = sameDay.find(
      (item) => item.offeredCourseId === course.id,
    );
    if (courseClass) {
      throw AppError.conflict(
        `This course already has a class on ${when(courseClass)}. Choose another day`,
      );
    }

    const teacherClass = overlapping.find((item) =>
      item.offeredCourse.instructorIds.some((id) =>
        course.instructorIds.includes(id),
      ),
    );
    if (teacherClass) {
      throw AppError.conflict(
        `The teacher of this course already teaches ${teacherClass.offeredCourse.course.courseCode} on ${when(teacherClass)}. Choose another time`,
      );
    }
  }
};
