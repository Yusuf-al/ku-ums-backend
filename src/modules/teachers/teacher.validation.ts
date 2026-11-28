import { z } from "zod";
import {
  AssessmentType,
  AssignmentStatus,
  DesignationType,
  EmploymentStatus,
} from "../../../generated/prisma/client";

export const dateSchema = z.union([z.string(), z.date()]).refine((value) => {
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}, "Invalid date");

export const createTeacherValidationSchema = z.object({
  userId: z.string("Invalid user ID"),

  fatherName: z
    .string()
    .trim()
    .min(2, "Father name must be at least 2 characters")
    .max(100),

  motherName: z
    .string()
    .trim()
    .min(2, "Mother name must be at least 2 characters")
    .max(100),

  district: z.string().trim().min(2, "District is required").max(100),

  upazilla: z.string().trim().min(2, "Upazilla is required").max(100),

  address: z.string().trim().max(500).optional(),

  designation: z.enum(DesignationType).optional(),

  dateOfBirth: dateSchema,

  joiningDate: dateSchema.optional(),

  schoolId: z.string().uuid("Invalid school ID"),

  disciplineId: z.string().uuid("Invalid discipline ID"),

  officeLocation: z.string().trim().max(150).optional(),
});

export const updateTeacherValidationSchema = z.object({
  fatherName: z.string().trim().min(2).max(100).optional(),

  motherName: z.string().trim().min(2).max(100).optional(),

  district: z.string().trim().min(2).max(100).optional(),

  upazilla: z.string().trim().min(2).max(100).optional(),

  address: z.string().trim().max(500).nullable().optional(),

  designation: z.enum(DesignationType).nullable().optional(),

  dateOfBirth: dateSchema.optional(),

  joiningDate: dateSchema.nullable().optional(),

  schoolId: z.string().optional(),

  disciplineId: z.string().uuid().optional(),

  officeLocation: z.string().trim().max(150).nullable().optional(),

  employmentStatus: z.enum(EmploymentStatus).optional(),
});

export const createCourseAssessmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Assessment name must be at least 2 characters")
    .max(100, "Assessment name cannot exceed 100 characters"),

  type: z.enum(AssessmentType),

  maxMarks: z.coerce
    .number()
    .positive("Maximum marks must be greater than zero")
    .max(9999.99, "Maximum marks cannot exceed 9999.99"),

  weightPercentage: z.coerce
    .number()
    .positive("Weight percentage must be greater than zero")
    .max(100, "Weight percentage cannot exceed 100"),

  isRequired: z.boolean().optional().default(true),

  displayOrder: z.coerce.number().int().min(0).optional().default(0),

  status: z.enum(AssignmentStatus).optional(),
});

export type ICreateCourseAssessment = z.infer<
  typeof createCourseAssessmentSchema
>;
