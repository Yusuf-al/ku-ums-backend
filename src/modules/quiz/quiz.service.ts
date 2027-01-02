import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { markUnfinishedAttempts } from "../attemptQuiz/unfinishedAttempts.service";
import { IQuiz, IQuizQuestion } from "./quiz.interface";

const teacherCheck = async (courseId: string, teacherId: string) => {
  const instructor = await prisma.offeredCourseInstructor.findFirst({
    where: {
      offeredCourseId: courseId,
      teacherId,
    },
  });

  if (!instructor) {
    throw AppError.forbidden("Not assigned to offered course");
  }
};

const assertQuizTimes = (startAt: Date, endAt: Date) => {
  if (endAt <= startAt) {
    throw AppError.badRequest("The quiz must end after it starts");
  }
};

const createQuiz = async (
  courseId: string,
  assessmentId: string,
  teacherId: string,
  payload: IQuiz,
) => {
  await teacherCheck(courseId, teacherId);
  assertQuizTimes(new Date(payload.startAt), new Date(payload.endAt));

  const assessment = await prisma.courseAssessmentComponent.findUnique({
    where: { id: assessmentId },
  });

  if (
    !assessment ||
    assessment.offeredCourseId !== courseId ||
    assessment.type !== "QUIZ"
  ) {
    throw AppError.badRequest("Invalid QUIZ assessment component");
  }

  return prisma.quiz.create({
    data: {
      assessmentId,
      title: payload.title,
      description: payload.description,
      instructions: payload.instructions,
      startAt: new Date(payload.startAt),
      endAt: new Date(payload.endAt),
      durationMinutes: payload.durationMinutes,
      maxAttempts: payload.maxAttempts,
      shuffleQuestions: payload.shuffleQuestions,
      shuffleOptions: payload.shuffleOptions,
    },
  });
};

const getQuiz = async (id: string, teacherId: string) => {
  const quiz = await prisma.quiz.findUnique({
    where: { id },
    include: {
      assessment: {
        select: {
          offeredCourseId: true,
        },
      },
      questions: {
        include: {
          options: true,
        },
      },
    },
  });

  if (!quiz) {
    throw AppError.notFound("Quiz not found");
  }

  await teacherCheck(quiz.assessment.offeredCourseId, teacherId);

  return quiz;
};

const updateQuiz = async (
  id: string,
  teacherId: string,
  payload: Partial<IQuiz>,
) => {
  const quiz = await getQuiz(id, teacherId);

  if (quiz.status !== "DRAFT") {
    throw AppError.badRequest("Only draft quizzes may be edited");
  }
  assertQuizTimes(
    new Date(payload.startAt ?? quiz.startAt),
    new Date(payload.endAt ?? quiz.endAt),
  );

  return prisma.quiz.update({
    where: { id },
    data: {
      ...payload,
      startAt: payload.startAt ? new Date(payload.startAt) : undefined,
      endAt: payload.endAt ? new Date(payload.endAt) : undefined,
    },
  });
};

const publishQuiz = async (id: string, teacherId: string) => {
  // getQuiz already includes questions and their options
  const quiz = await getQuiz(id, teacherId);

  // Students already have their marks from a closed quiz
  if (quiz.status === "CLOSED") {
    throw AppError.badRequest("A closed quiz cannot be published again");
  }

  if (!quiz.questions.length) {
    throw AppError.badRequest("Quiz needs questions");
  }

  for (const question of quiz.questions) {
    const correctOptions = question.options.filter(
      (option) => option.isCorrect,
    ).length;

    if (
      question.options.length < 2 ||
      (question.type === "SINGLE_CHOICE" && correctOptions !== 1) ||
      (question.type === "MULTIPLE_CHOICE" && correctOptions < 1)
    ) {
      throw AppError.badRequest("Invalid question/options");
    }
  }

  return prisma.quiz.update({
    where: { id },
    data: { status: "PUBLISHED" },
    include: { questions: true },
  });
};

const closeQuiz = async (id: string, teacherId: string) => {
  await getQuiz(id, teacherId);

  const closed = await prisma.quiz.update({
    where: { id },
    data: {
      status: "CLOSED",
    },
  });

  // Students who were still working get the marks of their saved answers
  await markUnfinishedAttempts({ quizId: id }, { includeRunning: true });

  return closed;
};

//---------------Quiz questions----------------------------//

const checkQuiz = async (quizId: string, teacherId: string) => {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: {
      assessment: {
        select: {
          offeredCourseId: true,
        },
      },
    },
  });

  if (!quiz) {
    throw AppError.notFound("Quiz not found");
  }

  if (quiz.status !== "DRAFT") {
    throw AppError.badRequest("Quiz is not draft");
  }

  await teacherCheck(quiz.assessment.offeredCourseId, teacherId);
};

const questionData = (question: IQuizQuestion) => ({
  questionText: question.questionText,
  type: question.type,
  marks: question.marks,
  displayOrder: question.displayOrder,
  isRequired: question.isRequired,
});

const optionData = (question: IQuizQuestion) =>
  question.options.map((option) => ({
    optionText: option.optionText,
    isCorrect: option.isCorrect,
    displayOrder: option.displayOrder,
  }));

const withOptions = {
  options: { orderBy: { displayOrder: "asc" as const } },
};

const createManyQuizQuestions = async (
  quizId: string,
  teacherId: string,
  payload: IQuizQuestion[],
) => {
  await checkQuiz(quizId, teacherId);

  if (!payload.length) {
    throw AppError.badRequest("Please provide at least one question");
  }

  return prisma.$transaction(
    async (tx) => {
      const created = [];

      for (const question of payload) {
        const saved = await tx.quizQuestion.create({
          data: {
            quizId,
            ...questionData(question),
            options: { create: optionData(question) },
          },
          include: withOptions,
        });

        created.push(saved);
      }

      return created;
    },
    { maxWait: 10000, timeout: 60000 },
  );
};

const updateQuizQuestion = async (
  quizId: string,
  questionId: string,
  teacherId: string,
  payload: IQuizQuestion,
) => {
  await checkQuiz(quizId, teacherId);

  const existing = await prisma.quizQuestion.findFirst({
    where: { id: questionId, quizId },
  });

  if (!existing) {
    throw AppError.notFound("Question not found");
  }

  // Draft quizzes have no answers, so options can be safely replaced
  return prisma.quizQuestion.update({
    where: { id: questionId },
    data: {
      ...questionData(payload),
      options: { deleteMany: {}, create: optionData(payload) },
    },
    include: withOptions,
  });
};

export const quizServices = {
  createQuiz,
  getQuiz,
  updateQuiz,
  publishQuiz,
  closeQuiz,
  createManyQuizQuestions,
  updateQuizQuestion,
};
