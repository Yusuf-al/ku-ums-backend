import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import httpStatus from "http-status";
import { sendResponse } from "../../utils/sendResponse";
import { TeacherService } from "./teacher.service";
import {
  ICreateCourseAssessment,
  ICreateTeacher,
  ITeacherQuery,
} from "./teacher.interface";
import { UserRole } from "../../../generated/prisma/client";
import { requireDiscipline } from "../../utils/profileAccess";

const createTeacherIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await TeacherService.createTeacher(
      req.body as ICreateTeacher,
    );
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Teacher created successfully",
      data: result,
    });
  },
);

const allTeachersFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await TeacherService.getAllTeacher(
      req.query as ITeacherQuery,
      // Staff and teachers only see their own discipline
      req.user.role === UserRole.SUPER_ADMIN
        ? undefined
        : requireDiscipline(req.user),
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "All Teachers",
      data: result,
    });
  },
);

const teacherProfile = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = req.params.id;
    const result = await TeacherService.getTeacherProfile(teacherId as string);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Teacher Profile",
      data: result,
    });
  },
);

const teacherAssignedCourses = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    let teacherId;
    if (req.user.role === UserRole.TEACHER) {
      teacherId = req.user.tid;
    }

    const result = await TeacherService.getAssignedCourses(teacherId as string);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "All Assigned Courses",
      data: result,
    });
  },
);

const teacherSelfProfile = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const role = req.user?.role;
    let teacherId;
    if (role === UserRole.TEACHER) {
      teacherId = req.user?.tid;
    }

    const result = await TeacherService.getTeacherProfile(teacherId);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student Profile",
      data: result,
    });
  },
);

const newCourseAssesment = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const offeredCourseId = req.params.id;
    const payload = req.body;
    const teacherId = req.user.tid;

    const result = await TeacherService.createCourseAssessment(
      offeredCourseId as string,
      teacherId as string,
      payload as ICreateCourseAssessment,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "New Course Assignment has been created",
      data: result,
    });
  },
);

const assignedCourseData = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const offeredCourseId = req.params.id;
    const teacherId = req.user.tid;

    const result = await TeacherService.getAssignCourseData(
      offeredCourseId as string,
      teacherId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Course data",
      data: result,
    });
  },
);

const getTeacherAssignedStudents = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await TeacherService.getTeacherAssignedStudents(
      req.user.tid as string,
      req.query as any,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Teacher assigned students retrieved successfully",
      meta: result.meta,
      data: result.data,
    });
  },
);

export const TeacherController = {
  createTeacherIntoDB,
  allTeachersFromDB,
  teacherProfile,
  teacherAssignedCourses,
  teacherSelfProfile,
  newCourseAssesment,
  assignedCourseData,
  getTeacherAssignedStudents,
};
