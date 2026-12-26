import { Prisma, TermStatus } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { snapshotTermResults } from "../../utils/resultSnapshot";
import {
  lockCurrentTerm,
  lockTerm,
  refreshOfferedFlags,
} from "../../utils/termLifecycle";
import { reviewableEnrollments } from "../resultReview/resultReview.rules";

type Tx = Prisma.TransactionClient;

const getBlockers = async (
  tx: Tx,
  term: { id: string; status: TermStatus; completedAt: Date | null },
) => {
  if (term.completedAt) return ["This term is already completed"];

  // COMPLETED without completedAt = completed before the cleanup existed
  if (
    term.status !== TermStatus.IN_PROGRESS &&
    term.status !== TermStatus.COMPLETED
  ) {
    return ["Only a term that is in progress can be completed"];
  }

  const unpublished = await tx.studentTermEnrollment.count({
    where: { ...reviewableEnrollments(term.id), resultPublishedAt: null },
  });

  return unpublished > 0
    ? [
        `Results of ${unpublished} student(s) are not published yet. Completing the term deletes the marks and attendance they are based on`,
      ]
    : [];
};

/** What completing the term would do, for the confirmation dialog */
const getCompletionCheck = async (termId: string) => {
  const term = await prisma.academicTerm.findUnique({ where: { id: termId } });
  if (!term) throw AppError.notFound("Academic term not found");

  const ofTerm = { offeredCourse: { termId } };

  const [
    blockers,
    offeredCourses,
    classSchedules,
    classSessions,
    examSessions,
    assessments,
    chatGroups,
    publishedResults,
  ] = await Promise.all([
    getBlockers(prisma, term),
    prisma.offeredCourse.count({ where: { termId } }),
    prisma.classSchedule.count({ where: ofTerm }),
    prisma.classSession.count({ where: { classSchedule: ofTerm } }),
    prisma.examSession.count({ where: { courses: { some: ofTerm } } }),
    prisma.courseAssessmentComponent.count({ where: ofTerm }),
    prisma.chatGroup.count({ where: ofTerm }),
    prisma.studentCourseResult.count({
      where: { enrollment: { termId, resultPublishedAt: { not: null } } },
    }),
  ]);

  return {
    termId,
    canComplete: blockers.length === 0,
    blockers,
    willDelete: {
      offeredCourses,
      classSchedules,
      classSessions,
      examSessions,
      assessments,
    },
    willKeep: { publishedResults, archivedChatGroups: chatGroups },
  };
};

/**
 * Ends a term. Everything operational is deleted, children first because the
 * foreign keys are RESTRICT. Results, enrollments, registrations and academic
 * profiles stay; chat groups are archived with their messages.
 */
const completeTerm = async (termId: string) =>
  prisma.$transaction(
    async (tx) => {
      await lockCurrentTerm(tx);
      const term = await lockTerm(tx, termId, "UPDATE");

      const blockers = await getBlockers(tx, term);
      if (blockers.length) throw AppError.conflict(blockers.join(". "));

      const ofTerm = { offeredCourse: { termId } };

      // 1. Results no longer need the rows deleted below
      await snapshotTermResults(tx, termId);

      // 2. Assessments, quizzes and marks
      await tx.courseAssessmentMark.deleteMany({
        where: { assessmentComponent: ofTerm },
      });
      await tx.quizAttempt.deleteMany({
        where: { quiz: { assessment: ofTerm } },
      });
      await tx.quiz.deleteMany({ where: { assessment: ofTerm } });
      const assessments = await tx.courseAssessmentComponent.deleteMany({
        where: ofTerm,
      });

      // Drafts of rejected or cancelled registrations were never a result
      await tx.studentCourseResult.deleteMany({
        where: { ...ofTerm, isFinalized: false },
      });

      // 3. Class schedules with their sessions and attendance
      await tx.studentAttendance.deleteMany({
        where: { classSession: { classSchedule: ofTerm } },
      });
      const classSessions = await tx.classSession.deleteMany({
        where: { classSchedule: ofTerm },
      });
      const classSchedules = await tx.classSchedule.deleteMany({
        where: ofTerm,
      });

      // 4. Exam routine. A session can be shared, so only empty ones are deleted
      const examSessionIds = (
        await tx.examSession.findMany({
          where: { courses: { some: ofTerm } },
          select: { id: true },
        })
      ).map((session) => session.id);
      await tx.examSessionCourse.deleteMany({ where: ofTerm });
      const examSessions = await tx.examSession.deleteMany({
        where: { id: { in: examSessionIds }, courses: { none: {} } },
      });

      // 5. Offered courses
      await tx.chatGroup.updateMany({
        where: ofTerm,
        data: { isActive: false, offeredCourseId: null },
      });
      await tx.studentCourseResult.updateMany({
        where: ofTerm,
        data: { offeredCourseId: null },
      });
      await tx.studentTermRegistrationCourse.deleteMany({ where: ofTerm });

      const courseIds = (
        await tx.offeredCourse.findMany({
          where: { termId },
          select: { courseId: true },
        })
      ).map((offered) => offered.courseId);
      const offeredCourses = await tx.offeredCourse.deleteMany({
        where: { termId },
      });

      // 6. The term itself
      await tx.studentTermEnrollment.updateMany({
        where: { termId, resultPublishedAt: { not: null } },
        data: { status: "COMPLETED" },
      });
      const completed = await tx.academicTerm.update({
        where: { id: termId },
        data: {
          status: TermStatus.COMPLETED,
          isCurrent: false,
          completedAt: new Date(),
        },
      });

      const coursesReset = await refreshOfferedFlags(tx, courseIds);

      return {
        term: completed,
        deleted: {
          offeredCourses: offeredCourses.count,
          classSchedules: classSchedules.count,
          classSessions: classSessions.count,
          examSessions: examSessions.count,
          assessments: assessments.count,
        },
        coursesReset,
      };
    },
    { maxWait: 10_000, timeout: 120_000 },
  );

export const termCompletionService = { getCompletionCheck, completeTerm };
