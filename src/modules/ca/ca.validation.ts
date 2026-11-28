import { z } from "zod";
import {
  AssessmentType,
  AssignmentStatus,
} from "../../../generated/prisma/client";

export const updateCourseAssessmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Assessment name must be at least 2 characters")
    .max(100, "Assessment name cannot exceed 100 characters")
    .optional(),

  type: z.enum(AssessmentType).optional(),

  maxMarks: z.coerce
    .number()
    .positive("Maximum marks must be greater than zero")
    .max(9999.99, "Maximum marks cannot exceed 9999.99")
    .optional(),

  weightPercentage: z.coerce
    .number()
    .positive("Weight percentage must be greater than zero")
    .max(100, "Weight percentage cannot exceed 100")
    .optional(),

  isRequired: z.boolean().optional(),

  displayOrder: z.coerce.number().int().min(0).optional(),

  status: z.enum(AssignmentStatus).optional(),
});

const markValue = z.number().min(0).max(9999.99).nullable(); // null = clear the mark

const markItemSchema = z.object({
  studentId: z.string(),
  marksObtained: markValue,
  remarks: z.string().trim().max(500).optional(),
});

// Put / update marks for many students at once
export const saveAssessmentMarksSchema = z.object({
  marks: z
    .array(markItemSchema)
    .min(1, "At least one mark is required")
    .max(500)
    .refine(
      (items) => new Set(items.map((i) => i.studentId)).size === items.length,
      {
        message: "Duplicate students in request",
      },
    ),
});

// Update one student's mark (any single field)
export const updateAssessmentMarkSchema = z
  .object({
    marksObtained: markValue.optional(),
    remarks: z.string().trim().max(500).nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided to update",
  });
