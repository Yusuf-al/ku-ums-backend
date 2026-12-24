import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import { AttendanceService } from "./attendence.service";

const markAttendance = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = (req as any).user?.tid;

    if (!teacherId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await AttendanceService.markAttendance(teacherId, req.body);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Attendance marked successfully",
      data: result,
    });
  },
);

const checkMarkedAttendance = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = (req as any).user?.tid;
    const { id: classScheduleId } = req.params;
    const { courseId, sessionDate, startTime, endTime } = req.body;

    if (!teacherId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (
      !classScheduleId ||
      !courseId ||
      !sessionDate ||
      !startTime ||
      !endTime
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Class schedule ID, course ID, session date, start time and end time are required",
      });
    }

    const result = await AttendanceService.checkMarkedAttendance(
      sessionDate,
      startTime,
      endTime,
      teacherId,
      courseId,
      classScheduleId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: result.message,
      data: result,
    });
  },
);

const studentDailyAttendance = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const studentId = (req as any).user?.sid;

    if (!studentId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await AttendanceService.getStudentDailyAttendance(studentId);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Daily Attendance retrived successfully",
      data: result,
    });
  },
);

const studentAverageAttendance = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const studentId = (req as any).user?.sid;

    if (!studentId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result =
      await AttendanceService.getAttendancePercentageOfCourse(studentId);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: " Attendance percentage retrived successfully",
      data: result,
    });
  },
);

const getCourseStudentAttendanceAndMarks = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = (req as any).user?.tid;
    const { offeredCourseId } = req.params;

    if (!teacherId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await AttendanceService.getCourseStudentAttendanceAndMarks(
      teacherId,
      offeredCourseId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Course student attendance and marks retrieved successfully",
      data: result,
    });
  },
);

const getStudentCourseAttendanceHistory = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = (req as any).user?.tid;
    const { offeredCourseId, studentId } = req.params;

    if (!teacherId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const result = await AttendanceService.getStudentCourseHistory(
      teacherId,
      offeredCourseId as string,
      studentId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student attendance history retrieved successfully",
      data: result,
    });
  },
);

export const AttendanceController = {
  markAttendance,
  checkMarkedAttendance,
  studentDailyAttendance,
  studentAverageAttendance,
  getCourseStudentAttendanceAndMarks,
  getStudentCourseAttendanceHistory,
};
