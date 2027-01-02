import { z } from "zod";

const quizFields = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().nullable().optional(),
  instructions: z.string().nullable().optional(),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  durationMinutes: z
    .number()
    .int()
    .positive("Duration must be at least 1 minute")
    .nullable()
    .optional(),
  maxAttempts: z.number().int().positive(),
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
});

// The end is compared with the start in quiz.service.ts: an update can send only one of them
export const createQuizSchema = quizFields.extend({
  maxAttempts: quizFields.shape.maxAttempts.default(1),
  shuffleQuestions: quizFields.shape.shuffleQuestions.default(false),
  shuffleOptions: quizFields.shape.shuffleOptions.default(false),
});
export const updateQuizSchema = quizFields.partial();

export const quizQuestionSchema = z.object({
  questionText: z.string().trim().min(1, "Question text is required"),
  type: z.enum(["SINGLE_CHOICE", "MULTIPLE_CHOICE"]),
  marks: z.number().positive("Marks must be greater than 0").max(9999.99),
  displayOrder: z.number().int().min(0),
  isRequired: z.boolean().default(true),
  options: z
    .array(
      z.object({
        optionText: z.string().trim().min(1, "Every option needs text"),
        isCorrect: z.boolean(),
        displayOrder: z.number().int().min(0),
      }),
    )
    .min(2, "At least 2 options are required"),
});
export const quizQuestionsSchema = z.array(quizQuestionSchema);

export const createQuizParamsSchema = z.object({
  offeredCourseId: z.string().uuid(),
  assessmentId: z.string().uuid(),
});
export const quizIdSchema = z.object({ quizId: z.string().uuid() });
