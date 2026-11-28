import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

async function teacherCheck(courseId: string, teacherId: string) {
  const a = await prisma.offeredCourseInstructor.findFirst({
    where: { offeredCourseId: courseId, teacherId },
  });
  if (!a) throw AppError.forbidden("Not assigned to offered course");
}

export async function createQuiz(
  courseId: string,
  assessmentId: string,
  teacherId: string,
  p: any,
) {
  await teacherCheck(courseId, teacherId);
  const c = await prisma.courseAssessmentComponent.findUnique({
    where: { id: assessmentId },
  });
  if (!c || c.offeredCourseId !== courseId || c.type !== "QUIZ")
    throw AppError.badRequest("Invalid QUIZ assessment component");
  return prisma.quiz.create({
    data: {
      assessmentId,
      ...p,
      startAt: new Date(p.startAt),
      endAt: new Date(p.endAt),
    },
  });
}

export async function getQuiz(id: string, teacherId: string) {
  const q = await prisma.quiz.findUnique({
    where: { id },
    include: {
      assessment: {
        select: {
          offeredCourseId: true,
        },
      },
      questions: { include: { options: true } },
    },
  });
  if (!q) throw AppError.notFound("Quiz not found");
  await teacherCheck(q.assessment.offeredCourseId, teacherId);
  return q;
}
export async function updateQuiz(id: string, teacherId: string, p: any) {
  const q = await getQuiz(id, teacherId);
  if (q.status !== "DRAFT")
    throw AppError.badRequest("Only draft quizzes may be edited");
  return prisma.quiz.update({
    where: { id },
    data: {
      ...p,
      startAt: p.startAt ? new Date(p.startAt) : undefined,
      endAt: p.endAt ? new Date(p.endAt) : undefined,
    },
  });
}

export async function publishQuiz(id: string, teacherId: string) {
  const q = await getQuiz(id, teacherId);
  const assessment = await prisma.courseAssessmentComponent.findUnique({
    where: { id: q.assessmentId },
  });
  const qs = await prisma.quizQuestion.findMany({
    where: { quizId: id },
    include: { options: true },
  });
  if (!qs.length) throw AppError.badRequest("Quiz needs questions");
  for (const x of qs) {
    const n = x.options.filter((o) => o.isCorrect).length;
    if (
      x.options.length < 2 ||
      (x.type === "SINGLE_CHOICE" && n !== 1) ||
      (x.type === "MULTIPLE_CHOICE" && n < 1)
    )
      throw AppError.badRequest("Invalid question/options");
  }
  if (
    qs.reduce((s, x) => s + Number(x.marks), 0) !== Number(assessment?.maxMarks)
  )
    throw AppError.badRequest("Question total must equal component maxMarks");
  return prisma.quiz.update({ where: { id }, data: { status: "PUBLISHED" } });
}

export async function closeQuiz(id: string, teacherId: string) {
  await getQuiz(id, teacherId);
  return prisma.quiz.update({ where: { id }, data: { status: "CLOSED" } });
}
