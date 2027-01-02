import { Prisma, TermRegistrationStatus } from "../../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { deadline } from "../quiz/quiz.utils";
import { quizResultServices } from "./quizResult.service";

/** Each student has an own transaction. The database pool has 10 connections */
const AT_ONCE = 5;

const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

const markOne = (attemptId: string, submittedAt: Date) =>
  prisma.$transaction(async (tx) => {
    // The student can submit at the same moment: only one of the two marks it
    const open = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "quiz_attempts"
      WHERE "id" = ${attemptId} AND "status" = 'IN_PROGRESS' FOR UPDATE`;
    if (!open.length) return;

    const attempt = await tx.quizAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      include: { quiz: { include: { assessment: true } } },
    });
    await quizResultServices.gradeSync(tx, attempt, submittedAt, true);
  }, TX_OPTIONS);

/**
 * Marks the saved answers of students who ran out of time without submitting.
 * No timer runs on the server, so this is called where the marks are needed.
 * `includeRunning`: also those who still have time, for a quiz that was closed.
 * Returns how many could not be marked.
 */
export const markUnfinishedAttempts = async (
  where: Prisma.QuizAttemptWhereInput,
  { includeRunning = false } = {},
) => {
  const attempts = await prisma.quizAttempt.findMany({
    where: { ...where, status: "IN_PROGRESS" },
    select: {
      id: true,
      studentId: true,
      startedAt: true,
      quiz: {
        select: {
          durationMinutes: true,
          endAt: true,
          assessment: {
            select: { offeredCourseId: true },
          },
        },
      },
    },
  });

  const now = new Date();
  const ended = attempts
    .map((attempt) => ({
      ...attempt,
      closesAt: deadline(
        attempt.startedAt,
        attempt.quiz.durationMinutes,
        attempt.quiz.endAt,
      ),
    }))
    .filter((attempt) => includeRunning || attempt.closesAt < now);
  if (!ended.length) return 0;

  // Only approved students of the course get a mark
  const approved = await prisma.studentTermRegistrationCourse.findMany({
    where: {
      offeredCourseId: {
        in: [...new Set(ended.map((a) => a.quiz.assessment.offeredCourseId))],
      },
      registration: {
        status: TermRegistrationStatus.APPROVED,
        studentId: { in: [...new Set(ended.map((a) => a.studentId))] },
      },
    },
    select: {
      offeredCourseId: true,
      registration: { select: { studentId: true } },
    },
  });
  const approvedKeys = new Set(
    approved.map((r) => `${r.offeredCourseId}:${r.registration.studentId}`),
  );
  const queue = ended.filter((a) =>
    approvedKeys.has(`${a.quiz.assessment.offeredCourseId}:${a.studentId}`),
  );

  let failed = 0;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          await markOne(next.id, next.closesAt < now ? next.closesAt : now);
        } catch (error) {
          failed++;
          console.error(`Quiz attempt ${next.id} was not marked:`, error);
        }
      }
    }),
  );

  return failed;
};
