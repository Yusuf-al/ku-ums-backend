// courseResult.controller.ts
import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";

import { CourseResultService } from "./result.service";
import { CourseResultValidation } from "./result.validation";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";

const generateCourseResults = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = req.user?.tid as string;
    const { offeredCourseId } = req.params;
    

    if (!teacherId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await CourseResultService.generateCourseResults(
      teacherId,
      offeredCourseId as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: result.dryRun
        ? "Course results previewed successfully"
        : "Course results generated successfully",
      data: result,
    });
  },
);

const finalizeCourseResults = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = req.user?.tid as string;
    const { offeredCourseId } = req.params;

    if (!teacherId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await CourseResultService.finalizeCourseResults(
      teacherId,
      offeredCourseId as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Course results finalized successfully",
      data: result,
    });
  },
);

const listCourseResults = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = req.user?.tid as string;
    const { offeredCourseId } = req.params;

    if (!teacherId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    // parse query here so page / limit / isFinalized are coerced to number / boolean
    const query = CourseResultValidation.listCourseResultsQuerySchema.parse(
      req.query,
    );

    const { meta, data } = await CourseResultService.listCourseResults(
      teacherId,
      offeredCourseId as string,
      query,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Course results retrieved successfully",
      meta, // remove if your sendResponse has no `meta` field
      data,
    });
  },
);

const getStudentCourseResult = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = req.user?.tid as string;
    const { offeredCourseId, studentId } = req.params;

    if (!teacherId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await CourseResultService.getStudentCourseResult(
      teacherId,
      offeredCourseId as string,
      studentId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student course result retrieved successfully",
      data: result,
    });
  },
);

const myCourseResult = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const studentId = req.user?.sid as string;
    const { offeredCourseId } = req.params;

    if (!studentId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await CourseResultService.myCourseResult(
      studentId,
      offeredCourseId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Course result retrieved successfully",
      data: result,
    });
  },
);

export const CourseResultController = {
  generateCourseResults,
  finalizeCourseResults,
  listCourseResults,
  getStudentCourseResult,
  myCourseResult,
};
