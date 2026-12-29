import { z } from "zod";
import { AnnouncementScope } from "../../../generated/prisma/client";

const targetShape = {
  scope: z.enum(AnnouncementScope, "Select who the announcement is for"),
  admissionSession: z.string("Invalid admission session").trim().optional(),
  disciplineId: z.string("Invalid discipline").trim().optional(),
  schoolId: z.string("Invalid school").trim().optional(),
};

const targetValidationSchema = z.object(targetShape);

const saveAnnouncementValidationSchema = z.object({
  ...targetShape,
  title: z
    .string("Title is required")
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(200, "Title cannot exceed 200 characters"),
  // express.json() accepts 100 KB, and a Bangla letter takes 3 bytes
  content: z
    .string("Content must be text")
    .max(30_000, "The text is too long. Attach it as a file instead")
    .default(""),
  attachmentIds: z
    .array(z.string("Invalid file"))
    .max(10, "At most 10 files can be attached")
    .default([])
    .transform((ids) => [...new Set(ids)]),
});

const decideValidationSchema = z.object({
  revision: z.number("Open the announcement before you decide").int().min(1),
  remarks: z
    .string("Reason must be text")
    .trim()
    .max(500, "Reason cannot exceed 500 characters")
    .optional(),
});

export const announcementValidators = {
  targetValidationSchema,
  saveAnnouncementValidationSchema,
  decideValidationSchema,
};
