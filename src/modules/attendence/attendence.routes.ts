import { Router } from "express";
import { AttendanceController } from "./attendence.controller";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";

const AttendanceRoutes = Router();

// POST /api/v1/attendance/mark
AttendanceRoutes.post(
  "/mark",
  auth([UserRole.TEACHER]),
  AttendanceController.markAttendance,
);

AttendanceRoutes.post(
  "/check-marked/:id",
  auth([UserRole.TEACHER]),
  AttendanceController.checkMarkedAttendance,
);

AttendanceRoutes.get(
  "/daily-attendance",
  auth([UserRole.STUDENT]),
  AttendanceController.studentDailyAttendance,
);
AttendanceRoutes.get(
  "/average-attendance",
  auth([UserRole.STUDENT]),
  AttendanceController.studentAverageAttendance,
);

AttendanceRoutes.get(
  "/:offeredCourseId/students",
  auth([UserRole.TEACHER]),
  AttendanceController.getCourseStudentAttendanceAndMarks,
);

AttendanceRoutes.get(
  "/:offeredCourseId/students/:studentId/history",
  auth([UserRole.TEACHER]),
  AttendanceController.getStudentCourseAttendanceHistory,
);

export default AttendanceRoutes;
