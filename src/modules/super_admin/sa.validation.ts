import { z } from "zod";
import { dateSchema } from "../teachers/teacher.validation";

export const staffSchema = z.object({
  schoolId: z.string().trim().min(1, "School ID is required"),
  disciplineId: z.string().trim().min(1, "Discipline ID is required"),
  jobTitle: z
    .string()
    .trim()
    .min(1, "Job title is required")
    .max(120, "Job title is too long"),
  userId: z.string().trim().min(1, "User ID is required"),
  initialPassword: z.string().max(255).optional(),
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
  dateOfBirth: dateSchema,
  joiningDate: z
    .string()
    .trim()
    .min(1, "Joining date is required")
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: "Joining date must be a valid date string",
    }),
});
