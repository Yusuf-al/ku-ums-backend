import { z } from "zod";
import { PreviousExamType, ProfileStatus } from "../../../generated/prisma/client";

const createStudentProfileValidationSchema = z.object({
  admissionSession: z
    .string()
    .trim()
    .min(1, "Admission session is required")
    .max(40, "2026-2027 should like this"),

  fatherName: z
    .string()
    .trim()
    .min(2, "Father's name must be at least 2 characters"),

  motherName: z
    .string()
    .trim()
    .min(2, "Mother's name must be at least 2 characters"),

  district: z.string().trim().min(1, "District is required"),
  upazilla: z.string().trim().min(1, "Upazilla is required"),
  address: z.string().trim().nullable().optional(),
  discipline: z.string().trim(),
  userId: z.string(),
  initialPassword: z.string().max(255).optional(),
  dateOfBirth: z.coerce.date({
    message: "Invalid date of birth",
  }),

  admissionDate: z.coerce.date({
    message: "Invalid admission date",
  }),
  pastAcademicProfile: z
    .array(
      z.object({
        examName: z.enum(PreviousExamType),
        passingYear: z.number().int().min(1900).max(new Date().getFullYear()),
        gpa: z.number().min(0).max(5),
        board: z.string().trim().max(100).nullable().optional(),
      }),
    )
    .default([]),
});

const updateStudentStatusSchema = z.object({
  status: z.enum([ProfileStatus.ACTIVE, ProfileStatus.BLOCKED], {
    message: "Status must be ACTIVE or BLOCKED",
  }),
});

export const studentValidator = {
  updateStudentStatusSchema,
  createStudentProfileValidationSchema,
};

// export const createStudentPastAcademicValidationSchema = z.object({
//   examName: z.enum(PreviousExamType, {
//     message: "Invalid previous exam type",
//   }),

//   passingYear: z
//     .number()
//     .int()
//     .min(1900, "Invalid passing year")
//     .max(new Date().getFullYear(), "Passing year cannot be in the future"),

//   gpa: z
//     .number()
//     .min(0, "GPA cannot be negative")
//     .max(5, "GPA cannot exceed 5"),

//   board: z
//     .string()
//     .trim()
//     .max(100, "Board cannot exceed 100 characters")
//     .nullable()
//     .optional(),

//   pastAcademicProfile: z
//     .array(
//       z.object({
//         examName: z.enum(PreviousExamType),
//         passingYear: z.number().int().min(1900).max(new Date().getFullYear()),
//         gpa: z.number().min(0).max(5),
//         board: z.string().trim().max(100).nullable().optional(),
//       }),
//     )
//     .default([]),
// });
