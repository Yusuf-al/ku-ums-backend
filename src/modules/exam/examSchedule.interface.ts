import { ExamType } from "../../../generated/prisma/client";
export interface ICreateExamSchedule {
  title?: string;
  roomId: string;
  examDate: string;
  startTime: string;
  endTime: string;
  offeredCourseIds: string[];
  examType: ExamType;
}
