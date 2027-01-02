import { z } from "zod";
import {
  AcademicCalendarDayType,
  ExamType,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";

// validateRequest() parses req.body directly, so these are flat objects

const dateSchema = z.string().date("Date must be YYYY-MM-DD");
export const calendarDateSchema = dateSchema;
const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:mm (24 hour)");

const endAfterStart = (d: { startTime: string; endTime: string }) =>
  d.startTime < d.endTime;

const shiftSchema = z
  .object({ startTime: timeSchema, endTime: timeSchema })
  .refine(endAfterStart, {
    message: "Start time must be earlier than end time",
    path: ["endTime"],
  });

export const createExamScheduleSchema = z
  .object({
    title: z.string().trim().max(150).optional(),
    roomId: z.string().uuid("Select a room"),
    examDate: dateSchema,
    startTime: timeSchema,
    endTime: timeSchema,
    offeredCourseId: z.string().uuid("Select a course"),
    examType: z.enum(ExamType),
  })
  .refine(endAfterStart, {
    message: "Start time must be earlier than end time",
    path: ["endTime"],
  });

export const generateExamRoutineSchema = z
  .object({
    examType: z.enum(ExamType),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    shifts: z.array(shiftSchema).min(1).max(4).optional(),
  })
  .refine((d) => !d.startDate || !d.endDate || d.startDate <= d.endDate, {
    message: "startDate must not be after endDate",
    path: ["endDate"],
  });

export const examTypeSchema = z.object({
  examType: z.enum(ExamType, "A valid examType is required"),
});

export const upsertCalendarDaysSchema = z.object({
  days: z
    .array(
      z.object({
        date: dateSchema,
        type: z.enum(AcademicCalendarDayType),
        title: z.string().trim().max(150).optional(),
      }),
    )
    .min(1, "Send at least one day")
    .max(200)
    .refine((days) => new Set(days.map((d) => d.date)).size === days.length, {
      message: "Each date can appear only once",
    }),
});

export const parseExamType = (input: unknown) => {
  const result = examTypeSchema.safeParse(input ?? {});
  if (!result.success) {
    throw AppError.badRequest("A valid examType is required");
  }
  return result.data.examType;
};
