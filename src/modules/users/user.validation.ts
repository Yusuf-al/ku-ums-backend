import { z } from "zod";
import { UserRole, UserStatus } from "../../../generated/prisma/client";

const createUserValidationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(150, "Name cannot exceed 150 characters"),

  email: z
    .string("Invalid email address")
    .trim()
    .max(255, "Email cannot exceed 255 characters")
    .transform((value) => value.toLowerCase()),

  passwordHash: z
    .string()
    .max(255, "Password hash cannot exceed 255 characters")
    .nullable()
    .optional(),

  phone: z
    .string()
    .trim()
    .max(30, "Phone cannot exceed 30 characters")
    .nullable(),

  profileImage: z.string("Profile image must be a valid URL").optional(),

  role: z.enum(UserRole, {
    message: "Invalid user role",
  }),

  status: z
    .enum(UserStatus, {
      message: "Invalid user status",
    })
    .optional(),
});

export const userValidators = {
  createUserValidationSchema,
};
