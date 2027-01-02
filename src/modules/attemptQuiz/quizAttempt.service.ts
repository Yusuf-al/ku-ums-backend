import { Prisma, TermRegistrationStatus } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { shuffle } from "../../utils/shuffle";
import { studentQuestion } from "../../utils/studentQuestion";
import { deadline } from "../quiz/quiz.utils";
import { quizResultServices } from "./quizResult.service";
import { markUnfinishedAttempts } from "./unfinishedAttempts.service";

// Prisma's default transaction timeout is 5 seconds
const TX_OPTIONS = { maxWait: 10000, timeout: 30000 };

export const attemptDeadline = (a: any) =>
  deadline(a.startedAt, a.quiz.durationMinutes, a.quiz.endAt);

// Only an approved registration that includes this course counts
const checkStudentRegistration = async (
  tx: Prisma.TransactionClient | typeof prisma,
  studentId: string,
  offeredCourseId: string,
) => {
  const registration = await tx.studentTermRegistration.findFirst({
    where: {
      studentId,
      status: TermRegistrationStatus.APPROVED,
      courses: { some: { offeredCourseId } },
    },
  });

  if (!registration) {
    throw AppError.forbidden(
      "Only students with an approved registration for this course can take its quizzes",
    );
  }

  return registration;
};

// Get available quizzes for a student
const getAvailableQuizzes = async (
  studentId: string,
  offeredCourseId: string,
) => {
  await checkStudentRegistration(prisma, studentId, offeredCourseId);

  const now = new Date();

  const result = await prisma.quiz.findMany({
    where: {
      assessment: {
        offeredCourseId,
      },
      status: "PUBLISHED",
      startAt: {
        lte: now,
      },
      endAt: {
        gte: now,
      },
    },
    select: {
      id: true,
      title: true,
      description: true,
      startAt: true,
      endAt: true,
      durationMinutes: true,
      maxAttempts: true,
      assessment: {
        select: {
          id: true,
          name: true,
          maxMarks: true,
        },
      },
    },
    orderBy: {
      startAt: "asc",
    },
  });

  return result;
};

// Get quiz details for a student
const getStudentQuiz = async (studentId: string, quizId: string) => {
  await markUnfinishedAttempts({ quizId, studentId });

  const quiz = await prisma.quiz.findUnique({
    where: {
      id: quizId,
    },
    include: {
      assessment: true,

      questions: {
        include: {
          options: {
            orderBy: {
              displayOrder: "asc",
            },
          },
        },
        orderBy: {
          displayOrder: "asc",
        },
      },
    },
  });

  if (!quiz) {
    throw AppError.notFound("Quiz not found");
  }

  await checkStudentRegistration(
    prisma,
    studentId,
    quiz.assessment.offeredCourseId,
  );

  const now = new Date();

  if (quiz.status !== "PUBLISHED" || now < quiz.startAt || now > quiz.endAt) {
    throw AppError.badRequest("Quiz is currently unavailable");
  }

  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    instructions: quiz.instructions,
    startAt: quiz.startAt,
    endAt: quiz.endAt,
    durationMinutes: quiz.durationMinutes,
    maxAttempts: quiz.maxAttempts,
    questions: quiz.questions.map(studentQuestion),
  };
};

// Start a quiz attempt
const startQuizAttempt = async (studentId: string, quizId: string) => {
  // Before the checks below, which refuse a quiz that has ended
  await markUnfinishedAttempts({ quizId, studentId });

  const result = await prisma.$transaction(
    async (tx) => {
      const quiz = await tx.quiz.findUnique({
        where: { id: quizId },
        include: { assessment: true },
      });

      if (!quiz) {
        throw AppError.notFound("Quiz not found");
      }

      await checkStudentRegistration(
        tx,
        studentId,
        quiz.assessment.offeredCourseId,
      );

      const now = new Date();

      if (
        quiz.status !== "PUBLISHED" ||
        now < quiz.startAt ||
        now > quiz.endAt
      ) {
        throw AppError.badRequest("Quiz is currently unavailable");
      }

      const attempts = await tx.quizAttempt.findMany({
        where: { quizId, studentId },
        orderBy: { attemptNumber: "asc" },
      });

      const active = attempts.find((a) => a.status === "IN_PROGRESS");

      if (active) {
        const closesAt = attemptDeadline({ ...active, quiz });

        if (now <= closesAt) return active;

        // Time ran out: grade the saved answers and close it
        await quizResultServices.gradeSync(tx, { ...active, quiz }, closesAt);
        active.status = "SUBMITTED";
      }

      const used = attempts.filter((a) => a.status === "SUBMITTED").length;

      // Return instead of throwing, so the grading above isn't rolled back
      if (used >= quiz.maxAttempts) return null;

      const lastNumber = Math.max(0, ...attempts.map((a) => a.attemptNumber));

      return tx.quizAttempt.create({
        data: { quizId, studentId, attemptNumber: lastNumber + 1 },
      });
    },
    {
      ...TX_OPTIONS,
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );

  if (!result) {
    throw AppError.forbidden("Attempt limit reached");
  }

  return result;
};

//Save or update a student's answer
const saveQuizAnswer = async (
  studentId: string,
  attemptId: string,
  questionId: string,
  optionIds: string[],
) => {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.quizAttempt.findUnique({
      where: {
        id: attemptId,
      },
      include: {
        quiz: true,
      },
    });

    if (!attempt || attempt.studentId !== studentId) {
      throw AppError.notFound("Attempt not found");
    }

    if (
      attempt.status !== "IN_PROGRESS" ||
      new Date() > attemptDeadline(attempt)
    ) {
      throw AppError.badRequest("Attempt is closed");
    }

    const question = await tx.quizQuestion.findFirst({
      where: {
        id: questionId,
        quizId: attempt.quizId,
      },
      include: {
        options: true,
      },
    });

    if (!question) {
      throw AppError.notFound("Question not found");
    }

    const uniqueOptionIds = [...new Set(optionIds)];

    if (
      uniqueOptionIds.some(
        (optionId) =>
          !question.options.some((option) => option.id === optionId),
      )
    ) {
      throw AppError.badRequest("Invalid answer options");
    }

    if (question.type === "SINGLE_CHOICE" && uniqueOptionIds.length > 1) {
      throw AppError.badRequest("Only one option can be selected");
    }

    const answer = await tx.quizAttemptAnswer.upsert({
      where: {
        attemptId_questionId: {
          attemptId,
          questionId,
        },
      },
      create: {
        attemptId,
        questionId,
      },
      update: {},
    });

    await tx.quizAttemptAnswerOption.deleteMany({
      where: {
        answerId: answer.id,
      },
    });

    if (uniqueOptionIds.length > 0) {
      await tx.quizAttemptAnswerOption.createMany({
        data: uniqueOptionIds.map((optionId) => ({
          answerId: answer.id,
          optionId,
        })),
        skipDuplicates: true,
      });
    }

    return {
      message: "Answer saved successfully",
      saved: true,
    };
  }, TX_OPTIONS);
};

type QuizQuestions = Prisma.QuizQuestionGetPayload<{
  include: { options: true };
}>[];

/** The questions as this student sees them. displayOrder is the new position, clients sort by it */
const questionsInOrder = (attempt: {
  id: string;
  quiz: {
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    questions: QuizQuestions;
  };
}) => {
  const { shuffleQuestions, shuffleOptions, questions } = attempt.quiz;
  const renumber = <T extends { id: string }>(items: T[], mix: boolean) =>
    mix
      ? shuffle(items, attempt.id).map((item, i) => ({
          ...item,
          displayOrder: i + 1,
        }))
      : items;

  return renumber(questions, shuffleQuestions).map((question) =>
    studentQuestion({
      ...question,
      options: renumber(question.options, shuffleOptions),
    }),
  );
};

//Resume an existing quiz attempt
const resumeQuizAttempt = async (studentId: string, attemptId: string) => {
  const attempt = await prisma.quizAttempt.findUnique({
    where: {
      id: attemptId,
    },
    include: {
      quiz: {
        include: {
          questions: {
            include: {
              options: {
                orderBy: {
                  displayOrder: "asc",
                },
              },
            },
            orderBy: {
              displayOrder: "asc",
            },
          },
        },
      },
      answers: {
        include: {
          selectedOptions: true,
        },
      },
    },
  });

  if (!attempt || attempt.studentId !== studentId) {
    throw AppError.notFound("Attempt not found");
  }

  if (
    attempt.status !== "IN_PROGRESS" ||
    new Date() > attemptDeadline(attempt)
  ) {
    throw AppError.badRequest("Attempt is closed");
  }

  return {
    attemptId: attempt.id,
    attemptNumber: attempt.attemptNumber,
    deadline: attemptDeadline(attempt),
    questions: questionsInOrder(attempt),
    savedAnswers: attempt.answers.map((answer) => ({
      questionId: answer.questionId,
      selectedOptionIds: answer.selectedOptions.map(
        (option) => option.optionId,
      ),
    })),
  };
};

//Submit quiz and synchronize assessment marks
const submitQuizAttempt = async (studentId: string, attemptId: string) => {
  return prisma.$transaction(
    async (tx) => {
      const attempt = await tx.quizAttempt.findUnique({
        where: {
          id: attemptId,
        },
        include: {
          quiz: {
            include: {
              assessment: true,
            },
          },
        },
      });

      if (!attempt || attempt.studentId !== studentId) {
        throw AppError.notFound("Attempt not found");
      }

      if (attempt.status === "SUBMITTED") {
        return attempt;
      }

      if (attempt.status !== "IN_PROGRESS") {
        throw AppError.badRequest("Attempt is already closed");
      }

      await checkStudentRegistration(
        tx,
        studentId,
        attempt.quiz.assessment.offeredCourseId,
      );

      // Grade and synchronize CourseAssessmentMark atomically.
      const closesAt = attemptDeadline(attempt);
      const now = new Date();
      return quizResultServices.gradeSync(
        tx,
        attempt,
        now < closesAt ? now : closesAt,
      );
    },
    {
      ...TX_OPTIONS,
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

export const quizAttemptServices = {
  getAvailableQuizzes,
  getStudentQuiz,
  startQuizAttempt,
  saveQuizAnswer,
  resumeQuizAttempt,
  submitQuizAttempt,
};
