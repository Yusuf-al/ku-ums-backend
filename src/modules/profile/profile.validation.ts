import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { EmploymentStatus, UserRole } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { validateRequest } from "../../middleware/validateRequest";

const text = (label: string, min: number, max: number) =>
  z
    .string(`${label} must be text`)
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} cannot exceed ${max} characters`);

/** An empty value clears the field */
const optionalText = (label: string, max: number) =>
  z
    .string(`${label} must be text`)
    .trim()
    .max(max, `${label} cannot exceed ${max} characters`)
    .nullable()
    .transform((value) => value || null);

const profileShape = {
  name: text("Name", 2, 150).optional(),
  email: z
    .string("Email must be text")
    .trim()
    .toLowerCase()
    .max(255, "Email cannot exceed 255 characters")
    .pipe(z.email("Enter a valid email address"))
    .optional(),
  phone: z
    .string("Phone must be text")
    .trim()
    .regex(/^\+?[\d\s-]{6,29}$/, "Enter a valid phone number")
    .optional(),
  fatherName: text("Father's name", 2, 100).optional(),
  motherName: text("Mother's name", 2, 100).optional(),
  dateOfBirth: z.iso
    .date("Date of birth must be a valid date (YYYY-MM-DD)")
    .refine(
      (value) =>
        value > "1900-01-01" && value < new Date().toISOString().slice(0, 10),
      "Date of birth must be in the past",
    )
    .optional(),
  district: text("District", 2, 100).optional(),
  upazilla: text("Upazila", 2, 100).optional(),
  address: optionalText("Address", 500).optional(),
};

/** Unknown fields are an error: dropping them silently would look like a save */
const changesOf = <T extends z.ZodRawShape>(shape: T) =>
  z
    .strictObject(shape, {
      error: (issue) =>
        issue.code === "unrecognized_keys"
          ? `These fields cannot be changed here: ${issue.keys?.join(", ")}`
          : "Changes are required",
    })
    .refine(
      (changes) => Object.values(changes).some((value) => value !== undefined),
      "Change at least one field",
    );

const studentChanges = changesOf(profileShape);
const teacherChanges = changesOf({
  ...profileShape,
  officeLocation: optionalText("Office location", 150).optional(),
});

const reason = z
  .string("Reason is required")
  .trim()
  .min(5, "Explain why this has to be changed")
  .max(500, "Reason cannot exceed 500 characters");

const remarks = z
  .string("Remarks are required")
  .trim()
  .min(3, "Explain why the request is rejected")
  .max(500, "Remarks cannot exceed 500 characters");

const requestId = z.string("Change request is required").min(1);

/** Same endpoint, but the allowed fields depend on who sends the request */
const validateByRole =
  (schemas: Partial<Record<UserRole, z.ZodObject>>) =>
  (req: Request, res: Response, next: NextFunction) => {
    const schema = schemas[req.user.role as UserRole];
    if (!schema) return next(AppError.forbidden("Access forbidden"));

    return validateRequest(schema)(req, res, next);
  };

export const profileValidation = {
  createChangeRequest: validateByRole({
    STUDENT: z.object({ reason, changes: studentChanges }),
    TEACHER: z.object({ reason, changes: teacherChanges }),
  }),
  applyToStudent: validateRequest(
    z.object({ requestId, changes: studentChanges }),
  ),
  applyToTeacher: validateRequest(
    z.object({ requestId, changes: teacherChanges }),
  ),
  approve: validateRequest(
    z.object({
      remarks: z
        .string()
        .trim()
        .max(500, "Remarks cannot exceed 500 characters")
        .optional(),
    }),
  ),
  reject: validateRequest(z.object({ remarks })),
  updateStaff: validateByRole({
    STAFF: z.object({ changes: studentChanges }),
    SUPER_ADMIN: z.object({
      changes: changesOf({
        ...profileShape,
        jobTitle: text("Job title", 1, 120).optional(),
        employmentStatus: z
          .enum(EmploymentStatus, "Invalid employment status")
          .optional(),
        disciplineId: z.string("Invalid discipline").min(1).optional(),
      }),
    }),
  }),
};
