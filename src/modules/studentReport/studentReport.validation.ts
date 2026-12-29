import { z } from "zod";

const notifyStudentSchema = z.object({
  topic: z.enum(
    ["ATTENDANCE", "ASSESSMENT", "OVERALL_STUDY"],
    "Select what the student should improve",
  ),
  message: z
    .string("Write a message to the student")
    .trim()
    .min(10, "The message must have at least 10 characters")
    .max(500, "The message cannot exceed 500 characters"),
});

export const studentReportValidation = { notifyStudentSchema };
