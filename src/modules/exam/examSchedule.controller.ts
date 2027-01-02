import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import { examScheduleServices } from "./examSchedule.service";
import {
  ICreateExamSchedule,
  IGenerateExamRoutine,
  IUpsertCalendarDays,
} from "./examSchedule.interface";
import { calendarDateSchema, parseExamType } from "./examSchedule.validation";

const getScheduleOptionsFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.getScheduleOptions(req.user.role);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Scheduling options retrieved successfully",
      data: result,
    });
  },
);

const getExamSessionsFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.getExamSessions(
      req.user.role,
      parseExamType(req.query),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Exam sessions retrieved successfully",
      data: result,
    });
  },
);

const createExamScheduleIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.createExamSchedule(
      req.user.role,
      req.body as ICreateExamSchedule,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Exam scheduled as a draft",
      data: result,
    });
  },
);

const generateExamRoutineIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.generateExamRoutine(
      req.user.role,
      req.body as IGenerateExamRoutine,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Draft exam routine generated",
      data: result,
    });
  },
);

const publishExamRoutineIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.publishRoutine(
      req.user.role,
      parseExamType(req.body),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Exam routine published successfully",
      data: result,
    });
  },
);

const publishExamSessionIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.publishExamSchedule(
      req.user.role,
      req.params.examSessionId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Exam session published successfully",
      data: result,
    });
  },
);

const unpublishExamSessionIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.unpublishExamSchedule(
      req.user.role,
      req.params.examSessionId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Exam session moved back to draft",
      data: result,
    });
  },
);

const deleteExamSessionFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.deleteExamSchedule(
      req.user.role,
      req.params.examSessionId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Draft exam session deleted",
      data: result,
    });
  },
);

const discardExamDraftsFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.discardDrafts(
      req.user.role,
      parseExamType(req.query),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Draft routine discarded",
      data: result,
    });
  },
);

const getExamCalendarFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.getCalendarDays(req.user.role);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Exam calendar retrieved successfully",
      data: result,
    });
  },
);

const upsertExamCalendarIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.upsertCalendarDays(
      req.user.role,
      req.body as IUpsertCalendarDays,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Exam calendar saved",
      data: result,
    });
  },
);

const deleteExamCalendarDayFromDB = catchAsync(
  async (req: Request, res: Response) => {
    await examScheduleServices.deleteCalendarDay(
      req.user.role,
      calendarDateSchema.parse(req.params.date),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Removed from the calendar",
      data: null,
    });
  },
);

const getMyExamRoutineFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await examScheduleServices.getMyExamRoutine(req.user.sid);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Exam routine retrieved successfully",
      data: result,
    });
  },
);

export const examScheduleController = {
  getScheduleOptionsFromDB,
  getExamSessionsFromDB,
  createExamScheduleIntoDB,
  generateExamRoutineIntoDB,
  publishExamRoutineIntoDB,
  publishExamSessionIntoDB,
  unpublishExamSessionIntoDB,
  deleteExamSessionFromDB,
  discardExamDraftsFromDB,
  getExamCalendarFromDB,
  upsertExamCalendarIntoDB,
  deleteExamCalendarDayFromDB,
  getMyExamRoutineFromDB,
};
