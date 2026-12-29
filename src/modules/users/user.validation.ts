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

/** The same rules as the form on the website */
const changePasswordValidationSchema = z
  .object({
    oldPassword: z
      .string("Current password is required")
      .min(1, "Current password is required"),

    newPassword: z
      .string("New password is required")
      .min(6, "Password must be at least 6 characters long")
      .regex(/[a-z]/, "Password must contain at least 1 lowercase letter")
      .regex(/[A-Z]/, "Password must contain at least 1 uppercase letter")
      .regex(/[0-9]/, "Password must contain at least 1 number")
      .regex(
        /[^A-Za-z0-9]/,
        "Password must contain at least 1 special character",
      ),
  })
  .refine((data) => data.newPassword !== data.oldPassword, {
    message: "New password must be different from the current password",
    path: ["newPassword"],
  });

export const userValidators = {
  changePasswordValidationSchema,
  createUserValidationSchema,
};
