import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { studentReportController } from "./studentReport.controller";
import { studentReportValidation } from "./studentReport.validation";

const studentReportRoutes = Router();

// STAFF only: the current term of their own discipline, never one from the request

studentReportRoutes.get(
  "/",
  auth([UserRole.STAFF]),
  studentReportController.getStudentReport,
);

studentReportRoutes.post(
  "/students/:studentId/notify",
  auth([UserRole.STAFF]),
  validateRequest(studentReportValidation.notifyStudentSchema),
  studentReportController.notifyStudent,
);

export default studentReportRoutes;
