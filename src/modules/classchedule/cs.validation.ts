import { z } from "zod";
import { WeekDay } from "../../../generated/prisma/client";

const time12HourRegex = /^(0?[1-9]|1[0-2]):[0-5]\d\s*(AM|PM)$/i;

const scheduleItemSchema = z.object({
  day: z.enum(WeekDay, { message: "Select a day" }),
  classroomId: z.string({ message: "Select a classroom" }).min(1, {
    message: "Select a classroom",
  }),
  startTime: z.string().trim().regex(time12HourRegex, {
    message: "Use format like 11:00 AM",
  }),
  endTime: z.string().trim().regex(time12HourRegex, {
    message: "Use format like 12:00 PM",
  }),
});

export const createClassScheduleSchema = scheduleItemSchema.extend({
  offeredCourseId: z.string(),
  isActive: z.boolean().optional(),
});

export const createMultipleClassScheduleSchema = z.object({
  offeredCourseId: z.string(),
  schedules: z.array(scheduleItemSchema).min(1, {
    message: "Add at least one class",
  }),
  isActive: z.boolean().optional(),
});

export const bulkClassScheduleSchema = z.object({
  classes: z
    .array(scheduleItemSchema.extend({ offeredCourseId: z.string() }))
    .min(1, { message: "Add at least one class" })
    .max(500, { message: "Create at most 500 classes at once" }),
});

export const draftClassScheduleSchema = z.object({
  buildingId: z.string({ message: "Select a building" }).min(1, {
    message: "Select a building",
  }),
  /** The first one is the primary floor, the others are secondary */
  floorNos: z
    .array(z.int({ message: "Select a floor" }), { message: "Select a floor" })
    .min(1, { message: "Select a floor" })
    .refine((floors) => new Set(floors).size === floors.length, {
      message: "Select every floor only once",
    }),
});

export const classScheduleQuerySchema = z.object({
  academicYear: z.string().trim().optional(),
  academicTerm: z.string().trim().optional(),
});

export const updateClassScheduleSchema = z
  .object({
    day: z.enum(WeekDay).optional(),
    classroomId: z.string().optional(),
    startTime: z.string().trim().min(1).optional(),
    endTime: z.string().trim().min(1).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "Provide at least one field to update",
  });

export type IBulkClassSchedule = z.infer<typeof bulkClassScheduleSchema>;

export type IClassScheduleQuery = z.infer<typeof classScheduleQuerySchema>;

export type IDraftClassSchedule = z.infer<typeof draftClassScheduleSchema>;

export type ICreateClassSchedule = z.infer<typeof createClassScheduleSchema>;

export type IUpdateClassSchedule = z.infer<typeof updateClassScheduleSchema>;

export type IMultipleClassSchedule = z.infer<
  typeof createMultipleClassScheduleSchema
>;
