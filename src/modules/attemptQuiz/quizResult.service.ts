import { Prisma } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { grade } from "../../utils/grade";
import { lockCourseResult } from "../../utils/termLifecycle";

type TransactionClient = Prisma.TransactionClient;

const gradeSync = async (
  tx: TransactionClient,
  attempt: Prisma.QuizAttemptGetPayload<{
    include: {
      quiz: {
        include: {
          assessment: true;
        };
      };
    };
  }>,
  submittedAt: Date,
  // For attempts the student did not submit: a mark that the teacher entered
  // after the attempt started is the newer one, so it stays
  keepNewerMark = false,
) => {
  // Fetch quiz questions with their options
  const questions = await tx.quizQuestion.findMany({
    where: {
      quizId: attempt.quizId,
    },
    include: {
      options: true,
    },
  });

  // Fetch student's saved answers
  const savedAnswers = await tx.quizAttemptAnswer.findMany({
    where: {
      attemptId: attempt.id,
    },
    include: {
      selectedOptions: true,
    },
  });

  // Calculate quiz results
  const gradingResult = grade(
    questions,
    savedAnswers.map((answer) => ({
      questionId: answer.questionId,
      selectedOptionIds: answer.selectedOptions.map(
        (option) => option.optionId,
      ),
    })),
  );

  // Update answers with the same result in one query
  const answerIds = new Map(savedAnswers.map((a) => [a.questionId, a.id]));
  const groups = new Map<
    string,
    { ids: string[]; isCorrect: boolean; marksAwarded: number }
  >();

  for (const { questionId, isCorrect, marksAwarded } of gradingResult.results) {
    const answerId = answerIds.get(questionId);
    if (!answerId) continue;

    const key = `${isCorrect}:${marksAwarded}`;
    const group = groups.get(key) ?? { ids: [], isCorrect, marksAwarded };
    group.ids.push(answerId);
    groups.set(key, group);
  }

  for (const { ids, isCorrect, marksAwarded } of groups.values()) {
    await tx.quizAttemptAnswer.updateMany({
      where: { id: { in: ids } },
      data: { isCorrect, marksAwarded },
    });
  }

  // Update quiz attempt as submitted
  const updatedAttempt = await tx.quizAttempt.update({
    where: {
      id: attempt.id,
    },
    data: {
      status: "SUBMITTED",
      submittedAt,
      totalQuestions: gradingResult.totalQuestions,
      attemptedCount: gradingResult.attemptedCount,
      correctCount: gradingResult.correctCount,
      wrongCount: gradingResult.wrongCount,
      obtainedMarks: gradingResult.obtainedMarks,
    },
  });

  const offeredCourseId = attempt.quiz.assessment.offeredCourseId;

  let studentCourseResult = await tx.studentCourseResult.findFirst({
    where: {
      offeredCourseId,
      enrollment: { studentId: attempt.studentId },
    },
  });

  if (!studentCourseResult) {
    const enrollment = await tx.studentTermEnrollment.findFirst({
      where: {
        studentId: attempt.studentId,
        term: { offeredCourses: { some: { id: offeredCourseId } } },
      },
    });

    if (!enrollment) {
      throw AppError.badRequest(
        "Student is not enrolled for this term, so marks can't be recorded",
      );
    }

    studentCourseResult = await tx.studentCourseResult.upsert({
      where: {
        enrollmentId_offeredCourseId: {
          enrollmentId: enrollment.id,
          offeredCourseId,
        },
      },
      create: { enrollmentId: enrollment.id, offeredCourseId },
      update: {},
    });
  }

  // A finalized result is frozen: keep the graded attempt, but not its marks
  await lockCourseResult(tx, studentCourseResult.id);
  const { isFinalized } = await tx.studentCourseResult.findUniqueOrThrow({
    where: { id: studentCourseResult.id },
    select: { isFinalized: true },
  });
  if (isFinalized) {
    return { attempt: updatedAttempt, metrics: gradingResult };
  }

  if (keepNewerMark) {
    const mark = await tx.courseAssessmentMark.findUnique({
      where: {
        studentCourseResultId_assessmentComponentId: {
          studentCourseResultId: studentCourseResult.id,
          assessmentComponentId: attempt.quiz.assessmentId,
        },
      },
      select: { marksObtained: true, evaluatedAt: true },
    });
    if (
      mark?.marksObtained != null &&
      mark.evaluatedAt &&
      mark.evaluatedAt > attempt.startedAt
    ) {
      return { attempt: updatedAttempt, metrics: gradingResult };
    }
  }

  // Synchronize assessment marks
  await tx.courseAssessmentMark.upsert({
    where: {
      studentCourseResultId_assessmentComponentId: {
        studentCourseResultId: studentCourseResult.id,
        assessmentComponentId: attempt.quiz.assessmentId,
      },
    },
    create: {
      studentCourseResultId: studentCourseResult.id,
      assessmentComponentId: attempt.quiz.assessmentId,
      marksObtained: gradingResult.obtainedMarks,
      evaluatedAt: submittedAt,
    },
    update: {
      marksObtained: gradingResult.obtainedMarks,
      evaluatedAt: submittedAt,
    },
  });

  return {
    attempt: updatedAttempt,
    metrics: gradingResult,
  };
};

export const quizResultServices = {
  gradeSync,
};
