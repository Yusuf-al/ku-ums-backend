import { Request, Response } from "express";
import httpStatus from "http-status";

import { examScheduleServices } from "./examSchedule.service";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";

const createExamSchedule = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.createExamSchedule(
    req.user!.userId,
    req.user!.role,
    req.body,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Exam schedule created successfully",
    data: result,
  });
});

const publishExamSchedule = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.publishExamSchedule(
    req.params.examSessionId as string,
    req.user!.role,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Exam schedule published successfully",
    data: result,
  });
});

const getMyExamRoutine = catchAsync(async (req: Request, res: Response) => {
  const result = await examScheduleServices.getMyExamRoutine(req.user!.userId);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Student exam routine retrieved successfully",
    data: result,
  });
});

export const examScheduleController = {
  createExamSchedule,
  publishExamSchedule,
  getMyExamRoutine,
};
