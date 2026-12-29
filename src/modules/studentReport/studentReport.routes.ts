import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { studentReportController } from "./studentReport.controller";
import { studentReportValidation } from "./studentReport.validation";

const studentReportRoutes = Router();

// The current term of the user's own discipline, never one from the request.
// TEACHER: only discipline heads, which the controller checks
const reportRoles = [UserRole.STAFF, UserRole.TEACHER];

studentReportRoutes.get(
  "/",
  auth(reportRoles),
  studentReportController.getStudentReport,
);

studentReportRoutes.post(
  "/students/:studentId/notify",
  auth(reportRoles),
  validateRequest(studentReportValidation.notifyStudentSchema),
  studentReportController.notifyStudent,
);

export default studentReportRoutes;
