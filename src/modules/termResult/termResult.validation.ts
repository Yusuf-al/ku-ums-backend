import { z } from "zod";

const id = z.string();

export const publishTermParamsSchema = z.object({ termId: id });

export const termResultParamsSchema = z.object({
  studentId: id,
  termId: id,
});

export const termResultQuerySchema = z.object({
  includeAssessments: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export const cumulativeParamsSchema = z.object({ studentId: id });
