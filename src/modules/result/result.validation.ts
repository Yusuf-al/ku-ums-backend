// result.validation.ts
import { z } from "zod";
import { WEIGHTS } from "../../utils/resultCalculate";

const id = z.string().trim().min(1, "Id is required");

/** Marks a teacher typed on the Create Result page, one entry per student */
const studentMarks = (label: string, max: number) =>
  z
    .array(
      z.object({
        studentId: id,
        marks: z
          .number(`${label} marks must be a number`)
          .min(0, `${label} marks cannot be below 0`)
          .max(max, `${label} marks cannot exceed ${max}`)
          .multipleOf(0.01, `${label} marks can have at most 2 decimals`)
          .nullable(),
      }),
    )
    .max(1000, "Cannot process more than 1000 students at once")
    .refine(
      (items) => new Set(items.map((i) => i.studentId)).size === items.length,
      `Duplicate students in ${label.toLowerCase()} marks`,
    )
    .optional();

// POST /:offeredCourseId/results/generate  (body only)
const generateCourseResultValidationSchema = z
  .object({
    studentIds: z
      .array(id)
      .min(1, "Select at least one student")
      .max(1000, "Cannot process more than 1000 students at once")
      .optional(),

    dryRun: z.boolean("dryRun must be true or false").default(false),

    finalize: z.boolean("finalize must be true or false").default(false),

    overwriteFinalized: z
      .boolean("overwriteFinalized must be true or false")
      .default(false),

    // null removes the saved value; students left out keep theirs
    attendanceOverrides: studentMarks("Attendance", WEIGHTS.ATTENDANCE),
    finalExamMarks: studentMarks("Final exam", WEIGHTS.FINAL_EXAM),
  })
  .strict()
  .refine((body) => !(body.dryRun && body.finalize), {
    message: "finalize cannot be combined with dryRun",
    path: ["finalize"],
  });

// POST /:offeredCourseId/results/finalize  (body only)
const finalizeCourseResultValidationSchema = z
  .object({
    studentIds: z
      .array(id)
      .min(1, "Select at least one student")
      .max(1000, "Cannot finalize more than 1000 students at once")
      .optional(),
  })
  .strict();

// GET /:offeredCourseId/results  (query only – parsed in the controller)
const listCourseResultsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  isFinalized: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export type GenerateCourseResultBody = z.infer<
  typeof generateCourseResultValidationSchema
>;
export type FinalizeCourseResultBody = z.infer<
  typeof finalizeCourseResultValidationSchema
>;
export type ListCourseResultsQuery = z.infer<
  typeof listCourseResultsQuerySchema
>;

export const CourseResultValidation = {
  generateCourseResultValidationSchema,
  finalizeCourseResultValidationSchema,
  listCourseResultsQuerySchema,
};
