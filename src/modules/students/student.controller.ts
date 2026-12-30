import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import httpStatus from "http-status";
import { sendResponse } from "../../utils/sendResponse";

import {
  IStudentProfile,
  IStudentQuery,
  IUpdateStudentStatus,
} from "./student.interface";
import { StudentService } from "./student.service";
import { ProfileStatus, UserRole } from "../../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { scopeOf } from "../../utils/disciplineScope";

const createStudentIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await StudentService.createStudent(
      req.body as IStudentProfile,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Student Profile created successfully",
      data: result,
    });
  },
);

const allStudentsFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user?.id;

    const result = await StudentService.getAllStudent(
      req.query as IStudentQuery,
      userId as string,
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "All Students",
      data: result,
    });
  },
);

const studentProfile = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.params.id;
    const result = await StudentService.getStudentProfile(userId as string);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student Profile",
      data: result,
    });
  },
);

const studentSelfProfile = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const role = req.user?.role;

    let studentId;

    if (role === UserRole.STUDENT) {
      studentId = req.user?.sid;
    }

    const result = await StudentService.getStudentProfile(studentId as string);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student Profile",
      data: result,
    });
  },
);

const studentAssessments = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    

    const result = await StudentService.myAssessments(req.user?.sid as string);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student Assessments",
      data: result,
    });
  },
);

const updateStudentStatus = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await StudentService.updateStudentStatus(
      req.params.id as string,
      req.body as IUpdateStudentStatus,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message:
        result.status === ProfileStatus.BLOCKED
          ? "Student blocked"
          : "Student unblocked",
      data: result,
    });
  },
);

export const StudentController = {
  updateStudentStatus,
  createStudentIntoDB,
  allStudentsFromDB,
  studentProfile,
  studentSelfProfile,
  studentAssessments,
};
