import {
  AcademicCalendarDayType,
  ExamType,
} from "../../../generated/prisma/client";

export interface IExamShift {
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
}

export interface ICreateExamSchedule extends IExamShift {
  title?: string;
  roomId: string;
  examDate: string; // "YYYY-MM-DD"
  offeredCourseId: string;
  examType: ExamType;
}

export interface IGenerateExamRoutine {
  examType: ExamType;
  startDate?: string;
  endDate?: string;
  shifts?: IExamShift[];
}

export interface IUpsertCalendarDays {
  days: {
    date: string;
    type: AcademicCalendarDayType;
    title?: string;
  }[];
}

/** An offered course with everything the scheduling rules need. */
export interface IExamCourse {
  id: string;
  courseCode: string;
  title: string;
  disciplineId: string;
  disciplineCode: string;
  academicYear: string;
  academicTerm: string;
  isCompulsory: boolean;
  studentIds: Set<string>;
}

export interface IExamRoomInfo {
  id: string;
  buildingNumber: string;
  roomNumber: string;
  capacity: number;
  isActive: boolean;
}

/** One room + date + shift. Up to three disciplines can sit in it. */
export interface IPlannedSession {
  id: string;
  roomId: string;
  date: string;
  start: Date;
  end: Date;
  isPublished: boolean;
  courses: IExamCourse[];
}
