import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { UserRole } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { catchAsync } from "../../utils/catchAsync";
import { getHeadedDiscipline } from "../../utils/leadership";
import { requireDiscipline } from "../../utils/profileAccess";
import { sendResponse } from "../../utils/sendResponse";
import { textQuery } from "../../utils/textQuery";
import { IStudentReportQuery } from "./studentReport.interface";
import { studentReportService } from "./studentReport.service";

/** Staff: the discipline they work in. Teachers: only the one they are the head of */
const reportDisciplineOf = async (user: Request["user"]) => {
  if (user.role !== UserRole.TEACHER) return requireDiscipline(user);

  const discipline = await getHeadedDiscipline(user.id);
  if (!discipline) {
    throw AppError.forbidden(
      "Only the head of a discipline can open the attendance report",
    );
  }
  return discipline.id;
};

const getStudentReport = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await studentReportService.getStudentReport(
      await reportDisciplineOf(req.user),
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
      await reportDisciplineOf(req.user),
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
