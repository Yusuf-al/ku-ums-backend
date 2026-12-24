import { z } from "zod";
import { ExamType } from "../../../generated/prisma/client";

export const createExamScheduleSchema = z.object({
  body: z
    .object({
      title: z.string().max(150).optional(),
      roomId: z.string().uuid(),
      examDate: z.string().date(),
      startTime: z.string().datetime({ offset: true }),
      endTime: z.string().datetime({ offset: true }),
      offeredCourseIds: z.array(z.string().uuid()).min(1),
      examType: z.enum(ExamType),
    })
    .refine(
      (d) => new Date(d.startTime).getTime() < new Date(d.endTime).getTime(),
      {
        message: "Start time must be earlier than end time",
        path: ["endTime"],
      },
    )
    .refine(
      (d) => new Set(d.offeredCourseIds).size === d.offeredCourseIds.length,
      {
        message: "Duplicate offered course IDs are not allowed",
        path: ["offeredCourseIds"],
      },
    ),
});
