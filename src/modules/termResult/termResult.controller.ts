import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";

import { TermResultService } from "./termResult.service";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";

const includeAssessmentsOf = (req: Request) =>
  req.query.includeAssessments === "true";

/** ADMIN: publish a term once every discipline has submitted its results */
const publishTermResults = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { termId } = req.params;

    const result = await TermResultService.publishTermResults(
      termId as string,
      req.user.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Term results published successfully",
      data: result,
    });
  },
);

/** STUDENT: my result for one term (published only) */
const myTermResult = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const studentId = req.user?.sid as string;
    const { termId } = req.params;

    if (!studentId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await TermResultService.myTermResult(
      studentId,
      termId as string,
      includeAssessmentsOf(req),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Term result retrieved successfully",
      data: result,
    });
  },
);

/** STUDENT: my cumulative result + term history (published only) */
const myCumulativeResult = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const studentId = req.user?.sid as string;

    if (!studentId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await TermResultService.myCumulativeResult(studentId);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Cumulative result retrieved successfully",
      data: result,
    });
  },
);

/** ADMIN / TEACHER: any student's published term result (ADMIN: also drafts, once submitted) */
const getStudentTermResult = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { studentId, termId } = req.params;

    const result = await TermResultService.getStudentTermResult(
      req.user.role,
      studentId as string,
      termId as string,
      includeAssessmentsOf(req),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student term result retrieved successfully",
      data: result,
    });
  },
);

/** ADMIN / TEACHER: any student's cumulative result */
const getStudentCumulativeResult = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { studentId } = req.params;

    const result = await TermResultService.getStudentCumulativeResult(
      studentId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student cumulative result retrieved successfully",
      data: result,
    });
  },
);

export const TermResultController = {
  publishTermResults,
  myTermResult,
  myCumulativeResult,
  getStudentTermResult,
  getStudentCumulativeResult,
};
