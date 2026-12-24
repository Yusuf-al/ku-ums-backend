import { Request, Response } from "express";
import httpStatus from "http-status";

import AppError from "../../errors/AppError";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { examScheduleServices } from "./examSchedule.service";
import { examTypeSchema } from "./examSchedule.validation";

const parseExamType = (input: unknown) => {
  const result = examTypeSchema.safeParse(input ?? {});
  if (!result.success) {
    throw AppError.badRequest("A valid examType is required");
  }
  return result.data.examType;
};

const ok = <T>(res: Response, message: string, data: T) =>
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message,
    data,
  });

const getScheduleOptions = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.getScheduleOptions(req.user!.role);
  ok(res, "Scheduling options retrieved successfully", result);
});

const getExamSessions = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.getExamSessions(
    req.user!.role,
    parseExamType(req.query),
  );
  ok(res, "Exam sessions retrieved successfully", result);
});

const createExamSchedule = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.createExamSchedule(
    req.user!.role,
    req.body,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Exam scheduled as a draft",
    data: result,
  });
});

const generateExamRoutine = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.generateExamRoutine(
    req.user!.role,
    req.body,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Draft exam routine generated",
    data: result,
  });
});

const publishRoutine = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.publishRoutine(
    req.user!.role,
    parseExamType(req.body),
  );
  ok(res, "Exam routine published successfully", result);
});

const publishExamSchedule = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.publishExamSchedule(
    req.user!.role,
    req.params.examSessionId as string,
  );
  ok(res, "Exam session published successfully", result);
});

const unpublishExamSchedule = catchAsync(
  async (req: Request, res: Response) => {
    const result = await examScheduleServices.unpublishExamSchedule(
      req.user!.role,
      req.params.examSessionId as string,
    );
    ok(res, "Exam session moved back to draft", result);
  },
);

const deleteExamSchedule = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.deleteExamSchedule(
    req.user!.role,
    req.params.examSessionId as string,
  );
  ok(res, "Draft exam session deleted", result);
});

const discardDrafts = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.discardDrafts(
    req.user!.role,
    parseExamType(req.query),
  );
  ok(res, "Draft routine discarded", result);
});

const getCalendarDays = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.getCalendarDays(req.user!.role);
  ok(res, "Exam calendar retrieved successfully", result);
});

const upsertCalendarDays = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.upsertCalendarDays(
    req.user!.role,
    req.body,
  );
  ok(res, "Exam calendar saved", result);
});

const getMyExamRoutine = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.getMyExamRoutine(req.user.sid);
  ok(res, "Exam routine retrieved successfully", result);
});

export const examScheduleController = {
  getScheduleOptions,
  getExamSessions,
  createExamSchedule,
  generateExamRoutine,
  publishRoutine,
  publishExamSchedule,
  unpublishExamSchedule,
  deleteExamSchedule,
  discardDrafts,
  getCalendarDays,
  upsertCalendarDays,
  getMyExamRoutine,
};
