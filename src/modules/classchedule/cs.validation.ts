import { z } from "zod";
import { WeekDay } from "../../../generated/prisma/client";

const time12HourRegex = /^(0?[1-9]|1[0-2]):[0-5]\d\s*(AM|PM)$/i;

export const createClassScheduleSchema = z.object({
  offeredCourseId: z.string(),
  classroomId: z.string(),
  day: z.enum(WeekDay),
  startTime: z.string().trim().regex(time12HourRegex, {
    message: "Use format like 11:00 AM",
  }),
  endTime: z.string().trim().regex(time12HourRegex, {
    message: "Use format like 12:00 PM",
  }),
  isActive: z.boolean().optional(),
});

const scheduleItemSchema = z.object({
  day: z.enum(WeekDay),
  classroomId: z.string(),
  startTime: z.string().trim().min(1),
  endTime: z.string().trim().min(1),
});

export const createMultipleClassScheduleSchema = z.object({
  offeredCourseId: z.string().uuid(),
  schedules: z.array(scheduleItemSchema).min(1),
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

export type IUpdateClassSchedule = z.infer<typeof updateClassScheduleSchema>;

export type IMultipleClassSchedule = z.infer<
  typeof createMultipleClassScheduleSchema
>;
