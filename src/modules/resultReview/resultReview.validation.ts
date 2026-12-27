import { z } from "zod";

const remarks = z
  .string("Remarks are required")
  .trim()
  .min(3, "Explain what has to be corrected")
  .max(500, "Remarks cannot exceed 500 characters");

const approveStudentSchema = z.object({
  remarks: z
    .string()
    .trim()
    .max(500, "Remarks cannot exceed 500 characters")
    .optional(),
});

const returnStudentSchema = z.object({
  resultIds: z
    .array(z.string().min(1))
    .min(1, "Select at least one course to return"),
  remarks,
});

const approveAndSubmitSchema = z.object({
  reviewToken: z.string("Review the results first").min(1),
});

const returnDisciplineSchema = z.object({ remarks });

export const resultReviewValidation = {
  approveStudentSchema,
  returnStudentSchema,
  approveAndSubmitSchema,
  returnDisciplineSchema,
};
