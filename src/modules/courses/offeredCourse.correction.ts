import { Prisma } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { assertInScope, DisciplineScope } from "../../utils/disciplineScope";
import {
  assertTermAllows,
  lockCourseLists,
  lockTerm,
  refreshOfferedFlags,
} from "../../utils/termLifecycle";
import {
  deleteChatFiles,
  deleteChatGroups,
} from "../courseChat/courseChat.cleanup";
import { announceChatChanges } from "../terms/registration.effects";
import { IUpdateOfferedCourse } from "./course.validation";

// For a course that was offered by mistake. Both actions stop as soon as a
// student has registered: the student's term bill was made from this course.

type Tx = Prisma.TransactionClient;

/** The default of 5 seconds is too short when the database is far from the server */
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

const plural = (count: number, one: string) =>
  `${count} ${count === 1 ? one : `${one}s`}`;

/** Locks the offered course, so that nobody can register while it changes */
const lockForCorrection = async (
  tx: Tx,
  offeredCourseId: string,
  scope: DisciplineScope,
) => {
  const found = await tx.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: { termId: true, disciplineId: true },
  });
  if (!found) throw AppError.notFound("Offered course not found");
  assertInScope(scope, found.disciplineId, "offered courses");

  // Same order as term registration: the term first, then the course
  const term = await lockTerm(tx, found.termId, "SHARE");
  assertTermAllows(term, "OFFER_COURSE");
  await lockCourseLists(tx, [offeredCourseId], "UPDATE");

  const offered = await tx.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: {
      id: true,
      courseId: true,
      course: { select: { courseCode: true, title: true } },
      _count: {
        select: {
          studentRegistrations: true,
          studentResults: true,
          assessmentComponents: true,
          examSessionCourses: true,
        },
      },
    },
  });
  if (!offered) throw AppError.notFound("Offered course not found");
  return offered;
};

type Offered = Awaited<ReturnType<typeof lockForCorrection>>;

const assertNoStudents = ({ course, _count }: Offered, action: string) => {
  if (_count.studentRegistrations > 0) {
    throw AppError.conflict(
      `${plural(_count.studentRegistrations, "student")} already registered for ${course.courseCode}, so it cannot be ${action}`,
    );
  }
  if (_count.examSessionCourses > 0) {
    throw AppError.conflict(
      `${course.courseCode} is in the exam routine, so it cannot be ${action}. Take it off the routine first`,
    );
  }
};

/** Takes the offer back completely. The course itself stays and can be offered again */
const cancelOfferedCourse = async (
  offeredCourseId: string,
  scope: DisciplineScope,
) => {
  const { files, chatMembers, ...result } = await prisma.$transaction(
    async (tx) => {
      const offered = await lockForCorrection(tx, offeredCourseId, scope);
      const { course, _count } = offered;
      assertNoStudents(offered, "cancelled");

      if (_count.assessmentComponents > 0 || _count.studentResults > 0) {
        throw AppError.conflict(
          `The teacher already created assessments for ${course.courseCode}, so it cannot be cancelled. Ask the teacher to delete them first`,
        );
      }
      const heldClasses = await tx.classSession.count({
        where: { classSchedule: { offeredCourseId } },
      });
      if (heldClasses > 0) {
        throw AppError.conflict(
          `Attendance was already taken for ${course.courseCode}, so it cannot be cancelled`,
        );
      }

      // Assigned teachers are removed by the database (CASCADE)
      const schedules = await tx.classSchedule.deleteMany({
        where: { offeredCourseId },
      });
      const chatMembers = await tx.chatGroupMember.findMany({
        where: { chatGroup: { offeredCourseId } },
        select: { userId: true, chatGroupId: true },
      });
      const chats = await deleteChatGroups(tx, { offeredCourseId });

      await tx.offeredCourse.delete({ where: { id: offeredCourseId } });
      await refreshOfferedFlags(tx, [offered.courseId]);

      return {
        id: offeredCourseId,
        courseCode: course.courseCode,
        title: course.title,
        deletedClassSchedules: schedules.count,
        files: chats.files,
        chatMembers,
      };
    },
    TX_OPTIONS,
  );

  // Only after the commit
  await Promise.all([
    announceChatChanges(
      chatMembers.map(({ userId, chatGroupId }) => ({
        userId,
        groupId: chatGroupId,
      })),
    ),
    deleteChatFiles(files),
  ]);
  return result;
};

/** Offered to the wrong year or term. Teachers and class schedules are kept */
const updateOfferedCourse = (
  offeredCourseId: string,
  payload: IUpdateOfferedCourse,
  scope: DisciplineScope,
) =>
  prisma.$transaction(async (tx) => {
    const offered = await lockForCorrection(tx, offeredCourseId, scope);
    assertNoStudents(offered, "changed");

    return tx.offeredCourse.update({
      where: { id: offeredCourseId },
      data: {
        academicYear: payload.academicYear,
        academicTerm: payload.academicTerm,
      },
      select: { id: true, academicYear: true, academicTerm: true },
    });
  }, TX_OPTIONS);

export const offeredCourseCorrection = {
  cancelOfferedCourse,
  updateOfferedCourse,
};
