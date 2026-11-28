import { z } from "zod";

export const createQuizSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().optional(),
    instructions: z.string().optional(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    durationMinutes: z.number().int().positive().nullable().optional(),
    maxAttempts: z.number().int().positive().default(1),
    shuffleQuestions: z.boolean().default(false),
    shuffleOptions: z.boolean().default(false),
  })
  .refine((x) => new Date(x.endAt) > new Date(x.startAt), {
    message: "endAt must be after startAt",
    path: ["endAt"],
  });
export const updateQuizSchema = createQuizSchema.partial();
export const createQuizParamsSchema = z.object({
  offeredCourseId: z.string().uuid(),
  assessmentId: z.string().uuid(),
});
export const quizIdSchema = z.object({ quizId: z.string().uuid() });
