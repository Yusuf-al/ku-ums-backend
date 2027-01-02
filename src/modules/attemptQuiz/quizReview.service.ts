import { Prisma } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { grade } from "../../utils/grade";
import { ON_COURSE_LIST } from "../../utils/termLifecycle";
import { markUnfinishedAttempts } from "./unfinishedAttempts.service";

const quizWithQuestions = {
  questions: {
    include: { options: { orderBy: { displayOrder: "asc" } } },
    orderBy: { displayOrder: "asc" },
  },
} satisfies Prisma.QuizInclude;

type ReviewQuiz = Prisma.QuizGetPayload<{ include: typeof quizWithQuestions }>;

const attemptWithAnswers = {
  answers: {
    select: {
      questionId: true,
      selectedOptions: { select: { optionId: true } },
    },
  },
} satisfies Prisma.QuizAttemptInclude;

type ReviewAttempt = Prisma.QuizAttemptGetPayload<{
  include: typeof attemptWithAnswers;
}>;

export type AnswerResult = "CORRECT" | "PARTIAL" | "WRONG" | "UNANSWERED";

/** The same marking as on submit, so the sheet always explains the mark */
const answersOf = (quiz: ReviewQuiz, attempt: ReviewAttempt) =>
  grade(
    quiz.questions,
    attempt.answers.map((answer) => ({
      questionId: answer.questionId,
      selectedOptionIds: answer.selectedOptions.map((item) => item.optionId),
    })),
  ).results.map((item) => {
    let result: AnswerResult = "WRONG";
    if (!item.selectedOptionIds.length) result = "UNANSWERED";
    else if (item.isCorrect) result = "CORRECT";
    else if (item.marksAwarded > 0) result = "PARTIAL";

    return {
      questionId: item.questionId,
      selectedOptionIds: item.selectedOptionIds,
      marksAwarded: item.marksAwarded,
      result,
    };
  });

const questionsOf = (quiz: ReviewQuiz) =>
  quiz.questions.map((question) => ({
    id: question.id,
    questionText: question.questionText,
    type: question.type,
    marks: Number(question.marks),
    options: question.options.map((option) => ({
      id: option.id,
      optionText: option.optionText,
      isCorrect: option.isCorrect,
    })),
  }));

const totalMarksOf = (quiz: ReviewQuiz) =>
  quiz.questions
    .reduce((sum, item) => sum.plus(item.marks), new Prisma.Decimal(0))
    .toNumber();

/** Submitted attempts only: answers stay hidden while the student still writes */
const answerSheet = async (quiz: ReviewQuiz, studentId: string) => {
  const attempts = await prisma.quizAttempt.findMany({
    where: { quizId: quiz.id, studentId, status: "SUBMITTED" },
    include: attemptWithAnswers,
    orderBy: { attemptNumber: "desc" },
  });
  if (!attempts.length) {
    throw AppError.notFound("There are no submitted answers for this quiz");
  }

  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      status: quiz.status,
      totalMarks: totalMarksOf(quiz),
    },
    questions: questionsOf(quiz),
    attempts: attempts.map((attempt) => ({
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      obtainedMarks: Number(attempt.obtainedMarks ?? 0),
      answers: answersOf(quiz, attempt),
    })),
  };
};

const quizOfAssessment = async (assessmentId: string) => {
  const quiz = await prisma.quiz.findUnique({
    where: { assessmentId },
    include: quizWithQuestions,
  });
  if (!quiz) throw AppError.notFound("This assessment has no quiz");
  return quiz;
};

/** One student's answers, for those who can read the marks of the assessment */
const getStudentAnswers = async (assessmentId: string, studentId: string) => {
  await markUnfinishedAttempts({ quiz: { assessmentId }, studentId });

  const [quiz, student] = await Promise.all([
    quizOfAssessment(assessmentId),
    prisma.student.findUnique({
      where: { id: studentId },
      select: { id: true, user: { select: { uid: true, name: true } } },
    }),
  ]);
  if (!student) throw AppError.notFound("Student not found");

  return {
    student: {
      id: student.id,
      uid: student.user.uid,
      name: student.user.name,
    },
    ...(await answerSheet(quiz, studentId)),
  };
};

/** The student's own answers. They hold the correct ones, so only after the quiz is closed */
const getMyAnswers = async (studentId: string, quizId: string) => {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: quizWithQuestions,
  });
  if (!quiz || quiz.status === "DRAFT") {
    throw AppError.notFound("Quiz not found");
  }
  if (quiz.status !== "CLOSED") {
    throw AppError.forbidden(
      "You can see your answers after the teacher closes the quiz",
    );
  }
  await markUnfinishedAttempts({ quizId, studentId }, { includeRunning: true });

  return answerSheet(quiz, studentId);
};

/** How the whole class answered each question */
const getQuestionSummary = async (assessmentId: string) => {
  await markUnfinishedAttempts({ quiz: { assessmentId } });
  const quiz = await quizOfAssessment(assessmentId);

  // The latest attempt is the one whose mark counts
  const attempts = await prisma.quizAttempt.findMany({
    where: {
      quizId: quiz.id,
      status: "SUBMITTED",
      student: {
        termRegistrations: {
          some: {
            ...ON_COURSE_LIST.registration,
            courses: {
              some: {
                offeredCourse: { assessmentComponents: { some: { id: assessmentId } } },
              },
            },
          },
        },
      },
    },
    include: attemptWithAnswers,
    orderBy: { attemptNumber: "desc" },
    distinct: ["studentId"],
  });

  const answers = new Map<string, ReturnType<typeof answersOf>>();
  for (const attempt of attempts) {
    for (const answer of answersOf(quiz, attempt)) {
      answers.set(answer.questionId, [
        ...(answers.get(answer.questionId) ?? []),
        answer,
      ]);
    }
  }

  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      status: quiz.status,
      totalMarks: totalMarksOf(quiz),
    },
    studentCount: attempts.length,
    averageMarks: attempts.length
      ? Number(
          (
            attempts.reduce((sum, a) => sum + Number(a.obtainedMarks ?? 0), 0) /
            attempts.length
          ).toFixed(2),
        )
      : null,
    questions: questionsOf(quiz).map((question) => {
      const given = answers.get(question.id) ?? [];
      const count = (result: AnswerResult) =>
        given.filter((answer) => answer.result === result).length;

      return {
        ...question,
        correct: count("CORRECT"),
        partial: count("PARTIAL"),
        wrong: count("WRONG"),
        unanswered: count("UNANSWERED"),
        options: question.options.map((option) => ({
          ...option,
          pickedBy: given.filter((answer) =>
            answer.selectedOptionIds.includes(option.id),
          ).length,
        })),
      };
    }),
  };
};

export const quizReviewServices = {
  getStudentAnswers,
  getMyAnswers,
  getQuestionSummary,
};
