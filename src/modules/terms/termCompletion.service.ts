import {
  NotificationType,
  Prisma,
  TermStatus,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { snapshotTermResults } from "../../utils/resultSnapshot";
import {
  chatGroupsOfTerm,
  deleteChatFiles,
  deleteChatGroups,
} from "../courseChat/courseChat.cleanup";
import {
  clearOldOfferedFlags,
  lockCurrentTerm,
  lockTerm,
} from "../../utils/termLifecycle";
import { removeTermNotifications } from "../notification/notification.events";
import {
  archiveTermPayments,
  countPaymentSlips,
} from "../payment/payment.lifecycle";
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

/**
 * This term, and terms completed when registrations and reviews were still kept.
 * Their leftovers would otherwise stay in the staff queue for good.
 */
const finishedTerms = (termId: string): Prisma.AcademicTermWhereInput => ({
  OR: [{ id: termId }, { completedAt: { not: null } }],
});

/** Published results as they must still be after the clean-up */
const countPreserved = async (tx: Tx) => {
  const published = { resultPublishedAt: { not: null } };
  const [enrollments, courseResults, profiles, incomplete] = [
    await tx.studentTermEnrollment.count({ where: published }),
    await tx.studentCourseResult.count({
      where: { enrollment: published, isFinalized: true },
    }),
    await tx.studentAcademicProfile.count(),
    // A result without its own copy of the course would lose its name and credit
    await tx.studentCourseResult.count({
      where: {
        enrollment: published,
        isFinalized: true,
        offeredCourseId: null,
        OR: [{ courseCode: null }, { courseCredit: null }],
      },
    }),
  ];
  return { enrollments, courseResults, profiles, incomplete };
};

/** What completing the term would do, for the confirmation dialog */
const getCompletionCheck = async (termId: string) => {
  const term = await prisma.academicTerm.findUnique({ where: { id: termId } });
  if (!term) throw AppError.notFound("Academic term not found");

  const ofTerm = { offeredCourse: { termId } };
  const chats = chatGroupsOfTerm(termId);
  const finished = finishedTerms(termId);

  const [
    blockers,
    offeredCourses,
    classSchedules,
    classSessions,
    examSessions,
    assessments,
    chatGroups,
    chatMessages,
    chatFiles,
    registrations,
    resultReviews,
    studentAlerts,
    publishedResults,
    paymentSlips,
  ] = await Promise.all([
    getBlockers(prisma, term),
    prisma.offeredCourse.count({ where: { termId } }),
    prisma.classSchedule.count({ where: ofTerm }),
    prisma.classSession.count({ where: { classSchedule: ofTerm } }),
    prisma.examSession.count({ where: { courses: { some: ofTerm } } }),
    prisma.courseAssessmentComponent.count({ where: ofTerm }),
    prisma.chatGroup.count({ where: chats }),
    prisma.chatMessage.count({ where: { chatGroup: chats } }),
    prisma.chatMessage.count({
      where: { chatGroup: chats, filePublicId: { not: null } },
    }),
    prisma.studentTermRegistration.count({ where: { academicTerm: finished } }),
    prisma.disciplineTermResult.count({ where: { term: finished } }),
    prisma.notification.count({
      where: { type: NotificationType.STUDENT_ALERT },
    }),
    prisma.studentCourseResult.count({
      where: { enrollment: { termId, resultPublishedAt: { not: null } } },
    }),
    countPaymentSlips(prisma, termId),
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
      chatGroups,
      chatMessages,
      chatFiles,
      registrations,
      resultReviews,
      studentAlerts,
    },
    willKeep: {
      publishedResults,
      // Only sent when the payment module is on
      ...(paymentSlips !== null && { paymentSlips }),
    },
  };
};

/**
 * Everything operational is deleted, children first because the foreign keys are
 * RESTRICT. Published results, their enrollments and the academic profiles stay.
 */
const deleteTermData = (termId: string) =>
  prisma.$transaction(
    async (tx) => {
      await lockCurrentTerm(tx);
      const term = await lockTerm(tx, termId, "UPDATE");

      const blockers = await getBlockers(tx, term);
      if (blockers.length) throw AppError.conflict(blockers.join(". "));

      const ofTerm = { offeredCourse: { termId } };
      const finished = finishedTerms(termId);
      const before = await countPreserved(tx);

      // 1. Results no longer need the rows deleted below
      await snapshotTermResults(tx, termId);
      // The year and term of study are stored on the registration only
      await tx.$executeRaw`
        UPDATE "student_term_enrollments" e
        SET "academicYear" = r."academicYear",
            "academicTerm" = r."academicRegTerm"
        FROM "student_term_registrations" r
        JOIN "academic_terms" t ON t."id" = r."academicTermId"
        WHERE r."studentId" = e."studentId"
          AND r."academicTermId" = e."termId"
          AND e."academicYear" IS NULL
          AND (t."id" = ${termId} OR t."completedAt" IS NOT NULL)`;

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

      // 3. Class schedules with their sessions and attendance. The student report
      // is calculated from these rows and the marks above, so it is gone with them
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

      // 5. Course chats
      const chats = await deleteChatGroups(tx, chatGroupsOfTerm(termId));

      // Payments leave the staff pages. Students keep their slips
      await archiveTermPayments(tx, termId);

      // 6. Registrations and offered courses
      await tx.studentCourseResult.updateMany({
        where: ofTerm,
        data: { offeredCourseId: null },
      });
      await tx.studentTermRegistrationCourse.deleteMany({
        where: {
          OR: [ofTerm, { registration: { academicTerm: finished } }],
        },
      });
      const registrations = await tx.studentTermRegistration.deleteMany({
        where: { academicTerm: finished },
      });

      const courseIds = (
        await tx.offeredCourse.findMany({
          where: { termId },
          select: { courseId: true },
        })
      ).map((offered) => offered.courseId);
      const offeredCourses = await tx.offeredCourse.deleteMany({
        where: { termId },
      });

      // 7. Result review. Who approved a published result stays on its enrollment
      const resultReviews = await tx.disciplineTermResult.deleteMany({
        where: { term: finished },
      });
      await tx.studentTermEnrollment.updateMany({
        where: { term: finished, reviewRemarks: { not: null } },
        data: { reviewRemarks: null },
      });
      // Left by rejected or cancelled registrations: there is no result in them
      await tx.studentTermEnrollment.deleteMany({
        where: {
          term: finished,
          resultPublishedAt: null,
          courseResults: { none: {} },
        },
      });

      // 8. Notifications that lead to something deleted above
      await removeTermNotifications(tx);

      // 9. The term itself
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

      // The deleted offers already make every course "Not Offered"
      await clearOldOfferedFlags(tx);

      // 10. Roll everything back if a published result was touched
      const after = await countPreserved(tx);
      if (
        after.incomplete > before.incomplete ||
        after.enrollments !== before.enrollments ||
        after.courseResults !== before.courseResults ||
        after.profiles !== before.profiles
      ) {
        throw AppError.conflict(
          "The clean-up would change published results, so nothing was deleted",
        );
      }

      return {
        term: completed,
        deleted: {
          offeredCourses: offeredCourses.count,
          classSchedules: classSchedules.count,
          classSessions: classSessions.count,
          examSessions: examSessions.count,
          assessments: assessments.count,
          chatGroups: chats.groups,
          chatMessages: chats.messages,
          registrations: registrations.count,
          resultReviews: resultReviews.count,
        },
        coursesReset: new Set(courseIds).size,
        chatFiles: chats.files,
      };
    },
    { maxWait: 10_000, timeout: 120_000 },
  );

/** Ends a term and permanently deletes its operational data */
const completeTerm = async (termId: string) => {
  const { chatFiles, ...result } = await deleteTermData(termId);

  // Vercel stops working once the response is sent, so wait for the files too
  return { ...result, chatFiles: await deleteChatFiles(chatFiles) };
};

export const termCompletionService = { getCompletionCheck, completeTerm };
