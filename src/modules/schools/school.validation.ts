import { z } from "zod";

const createSchoolValidationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "School name must be at least 2 characters")
    .max(150, "School name cannot exceed 150 characters"),

  code: z
    .string()
    .trim()
    .min(2, "School code must be at least 2 characters")
    .max(30, "School code cannot exceed 30 characters"),

  description: z.string().trim().nullable().optional(),

  email: z
    .email("Invalid email address")
    .max(255, "Email cannot exceed 255 characters")
    .nullable()
    .optional(),

  phone: z
    .string()
    .trim()
    .max(30, "Phone cannot exceed 30 characters")
    .nullable()
    .optional(),

  location: z
    .string()
    .trim()
    .max(255, "Location cannot exceed 255 characters")
    .nullable()
    .optional(),
});

const updateSchoolValidationSchema = z
  .strictObject(createSchoolValidationSchema.partial().shape)
  .refine((payload) => Object.keys(payload).length > 0, "Nothing to update");

const assignDeanValidationSchema = z.strictObject({
  teacherId: z
    .string("Please select a teacher")
    .trim()
    .min(1, "Please select a teacher"),
});

export const schoolValidators = {
  createSchoolValidationSchema,
  updateSchoolValidationSchema,
  assignDeanValidationSchema,
};
