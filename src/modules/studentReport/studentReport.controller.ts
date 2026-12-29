import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { requireDiscipline } from "../../utils/profileAccess";
import { sendResponse } from "../../utils/sendResponse";
import { textQuery } from "../../utils/textQuery";
import { IStudentReportQuery } from "./studentReport.interface";
import { studentReportService } from "./studentReport.service";

const getStudentReport = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await studentReportService.getStudentReport(
      requireDiscipline(req.user),
      textQuery(req) as IStudentReportQuery,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student report retrieved successfully",
      data: result,
    });
  },
);

const notifyStudent = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await studentReportService.notifyStudent(
      requireDiscipline(req.user),
      req.params.studentId as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "The student was notified",
      data: result,
    });
  },
);

export const studentReportController = { getStudentReport, notifyStudent };
