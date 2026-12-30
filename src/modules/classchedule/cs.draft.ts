import {
  OfferedCourseStatus,
  RoomStatus,
  RoomType,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { toMinutes, toTimeText } from "../../utils/convertTime";
import { assertTermAllows, ON_COURSE_LIST } from "../../utils/termLifecycle";
import { isLabCourse, planClasses, planKeys } from "./cs.generator";
import { IDraftClassSchedule } from "./cs.validation";

const TEACHING_ROOM_TYPES: RoomType[] = [
  RoomType.CLASSROOM,
  RoomType.LABORATORY,
  RoomType.SEMINAR_ROOM,
  RoomType.AUDITORIUM,
];

const groupOf = (course: { academicYear: string; academicTerm: string }) =>
  `${course.academicYear}|${course.academicTerm}`;

/**
 * A weekly schedule for the courses of one discipline that have no class yet, in
 * the rooms of the chosen floors. The first floor is the primary one: the others are
 * used when it has no free room. Nothing is saved: the staff member checks it first.
 */
export const draftClassSchedule = async (
  { buildingId, floorNos }: IDraftClassSchedule,
  disciplineId: string,
) => {
  const [term, rooms] = await Promise.all([
    prisma.academicTerm.findFirst({ where: { isCurrent: true } }),
    prisma.classroom.findMany({
      where: {
        academicBuildingId: buildingId,
        floorNo: { in: floorNos },
        status: RoomStatus.AVAILABLE,
        roomType: { in: TEACHING_ROOM_TYPES },
      },
      select: { id: true, capacity: true, roomType: true, floorNo: true },
      orderBy: { roomNo: "asc" },
    }),
  ]);

  if (!term) throw AppError.conflict("There is no current academic term");
  assertTermAllows(term, "SCHEDULE_CLASS");
  if (!rooms.length) {
    throw AppError.badRequest(
      "The chosen floors have no available classroom. Choose another floor",
    );
  }

  const offered = await prisma.offeredCourse.findMany({
    where: {
      termId: term.id,
      disciplineId,
      status: {
        notIn: [OfferedCourseStatus.CANCELLED, OfferedCourseStatus.COMPLETED],
      },
    },
    select: {
      id: true,
      academicYear: true,
      academicTerm: true,
      instructorIds: true,
      instructors: {
        select: {
          teacher: { select: { id: true, user: { select: { name: true } } } },
        },
      },
      course: {
        select: { courseCode: true, title: true, credit: true, type: true },
      },
      _count: {
        select: {
          classSchedules: { where: { isActive: true } },
          studentRegistrations: { where: ON_COURSE_LIST },
        },
      },
    },
  });
  if (!offered.length) {
    throw AppError.badRequest("No course is offered in the current term yet");
  }

  const open = offered
    .filter((item) => !item._count.classSchedules)
    .sort(
      (a, b) =>
        groupOf(a).localeCompare(groupOf(b)) ||
        a.course.courseCode.localeCompare(b.course.courseCode),
    );
  if (!open.length) {
    throw AppError.badRequest(
      "Every offered course already has a class schedule",
    );
  }

  const existing = await prisma.classSchedule.findMany({
    where: {
      isActive: true,
      OR: [
        { classroomId: { in: rooms.map((room) => room.id) } },
        { offeredCourse: { disciplineId, termId: term.id } },
        {
          offeredCourse: {
            instructorIds: { hasSome: open.flatMap((item) => item.instructorIds) },
          },
        },
      ],
    },
    select: {
      day: true,
      startTime: true,
      endTime: true,
      classroomId: true,
      offeredCourse: {
        select: {
          disciplineId: true,
          academicYear: true,
          academicTerm: true,
          instructorIds: true,
        },
      },
    },
  });

  const planned = planClasses(
    open.map((item) => ({
      id: item.id,
      type: item.course.type,
      credit: Number(item.course.credit),
      instructorIds: item.instructorIds,
      group: groupOf(item),
      students: item._count.studentRegistrations,
    })),
    rooms.map((room) => ({
      id: room.id,
      capacity: room.capacity,
      isLab: room.roomType === RoomType.LABORATORY,
      floorRank: floorNos.indexOf(room.floorNo),
    })),
    existing.map(({ day, startTime, endTime, classroomId, offeredCourse }) => ({
      day,
      start: toMinutes(startTime),
      end: toMinutes(endTime),
      keys: [
        planKeys.room(classroomId),
        ...offeredCourse.instructorIds.map(planKeys.teacher),
        ...(offeredCourse.disciplineId === disciplineId
          ? [planKeys.group(groupOf(offeredCourse))]
          : []),
      ],
    })),
  );

  const courseById = new Map(open.map((item) => [item.id, item]));
  const roomById = new Map(rooms.map((room) => [room.id, room]));

  return {
    disciplineId,
    alreadyScheduled: offered.length - open.length,
    courses: open.map((item) => ({
      id: item.id,
      courseCode: item.course.courseCode,
      title: item.course.title,
      credit: Number(item.course.credit),
      isLab: isLabCourse(item.course.type),
      academicYear: item.academicYear,
      academicTerm: item.academicTerm,
      instructorIds: item.instructorIds,
      instructors: item.instructors.map(({ teacher }) => ({
        id: teacher.id,
        name: teacher.user.name,
      })),
    })),
    classes: planned.map(({ courseId, minutes, place, problem }) => {
      const students = courseById.get(courseId)!._count.studentRegistrations;
      const seats = place && roomById.get(place.roomId)!.capacity;
      return {
        offeredCourseId: courseId,
        minutes,
        day: place?.day ?? null,
        startTime: place ? toTimeText(place.start) : null,
        endTime: place ? toTimeText(place.end) : null,
        classroomId: place?.roomId ?? null,
        problem: problem ?? null,
        warning:
          seats && students > seats
            ? `${students} students are registered, but the room has ${seats} seats`
            : null,
      };
    }),
  };
};
