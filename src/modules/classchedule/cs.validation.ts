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

export type ICreateClassSchedule = z.infer<typeof createClassScheduleSchema>;

export type IUpdateClassSchedule = z.infer<typeof updateClassScheduleSchema>;

export type IMultipleClassSchedule = z.infer<
  typeof createMultipleClassScheduleSchema
>;
