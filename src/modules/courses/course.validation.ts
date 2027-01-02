import { z } from "zod";
import {
  CourseStatus,
  OfferedCourseStatus,
} from "../../../generated/prisma/client";

const createCourseValidationSchema = z.object({
  courseCode: z
    .string()
    .trim()
    .min(1, "Course code is required")
    .max(30, "Course code cannot exceed 30 characters"),

  title: z
    .string()
    .trim()
    .min(1, "Course title is required")
    .max(200, "Course title cannot exceed 200 characters"),

  description: z.string().trim().nullable().optional(),
  // "Lab" gets lab rooms and longer classes in the one-click schedule
  type: z.string().trim().max(50).nullable().optional(),
  disciplineId: z.string("Invalid   discipline Id ").trim(),

  credit: z.coerce
    .number()
    .positive("Credit must be greater than 0")
    .max(99.99, "Credit cannot exceed 99.99")
    .refine(
      // 1.1 * 100 is 110.00000000000001
      (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
      "Credit can have at most 2 decimal places",
    ),
  status: z.enum(CourseStatus).default(CourseStatus.ACTIVE),
});

const offerMultipleCoursesSchema = z.object({
  courseIds: z.array(z.string()).min(1, "Select at least one course"),
  disciplineId: z.string(),
  termId: z.string(),
  academicTerm: z.string().trim().min(1),
  academicYear: z.string().trim().min(1),
});

const getCoursesQuerySchema = z.object({
  searchTerm: z.string().trim().optional(),
  discipline: z.string().trim().optional(),
  credit: z.coerce.number().positive().optional(),
  status: z.enum(CourseStatus).optional(),
  type: z.string().trim().optional(),
  // Text in the URL: z.boolean() refuses it, z.coerce makes "false" true
  isOffered: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(500).optional(),
  sortBy: z.string().trim().optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

const getOfferedCoursesQuerySchema = z.object({
  academicYear: z.string().trim().optional(),
  academicTerm: z.string().trim().optional(),
  disciplineId: z.string().trim().optional(),
  termId: z.string().trim().optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  sortBy: z.string().trim().optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

export type IOfferedCourseFilters = z.infer<
  typeof getOfferedCoursesQuerySchema
>;

export type IGetCoursesQuery = z.infer<typeof getCoursesQuerySchema>;

const updateMultipleOfferedCourseStatusSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "Select at least one offered course"),
  status: z.enum(OfferedCourseStatus),
});

const updateOfferedCourseSchema = z.object({
  academicYear: z.enum(
    ["1st Year", "2nd Year", "3rd Year", "4th Year"],
    "Select a valid academic year",
  ),
  academicTerm: z.enum(
    ["1st Term", "2nd Term", "Short Term"],
    "Select a valid academic term",
  ),
});

export type IUpdateOfferedCourse = z.infer<typeof updateOfferedCourseSchema>;

export const courseValidation = {
  createCourseValidationSchema,
  offerMultipleCoursesSchema,
  getCoursesQuerySchema,
  getOfferedCoursesQuerySchema,
  updateMultipleOfferedCourseStatusSchema,
  updateOfferedCourseSchema,
};
