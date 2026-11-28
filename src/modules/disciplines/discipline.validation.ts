import { z } from "zod";

const createDisciplineValidationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Discipline name must be at least 2 characters")
    .max(150, "Discipline name cannot exceed 150 characters"),

  code: z
    .string()
    .trim()
    .min(2, "Discipline code must be at least 2 characters")
    .max(30, "Discipline code cannot exceed 30 characters"),

  description: z.string().trim().nullable().optional(),

  email: z
    .string("Invalid email address")
    .trim()
    .max(255, "Email cannot exceed 255 characters")
    .nullable()
    .optional(),

  phone: z
    .string()
    .trim()
    .max(30, "Phone cannot exceed 30 characters")
    .nullable()
    .optional(),

  schoolId: z.string("Invalid school ID"),
});

export const DisciplineValidation = {
  createDisciplineValidationSchema,
};
