import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { CAControllers } from "./ca.controller";
import {
  saveAssessmentMarksSchema,
  updateCourseAssessmentSchema,
} from "./ca.validation";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";

const caRoutes = Router();

caRoutes.get(
  "/assessment/all",
  auth([UserRole.TEACHER]),
  CAControllers.getTeacherAssessmentsData,
);

caRoutes.get(
  "/assessment/:id",
  auth([UserRole.TEACHER, UserRole.STAFF, UserRole.SUPER_ADMIN]),
  CAControllers.getAssessmentData,
);
caRoutes.get(
  "/assessment/:id/quiz-summary",
  auth([UserRole.TEACHER, UserRole.STAFF, UserRole.SUPER_ADMIN]),
  CAControllers.getQuizSummary,
);
caRoutes.get(
  "/assessment/:id/quiz-answers/:studentId",
  auth([UserRole.TEACHER, UserRole.STAFF, UserRole.SUPER_ADMIN]),
  CAControllers.getQuizAnswers,
);
caRoutes.patch(
  "/assessment/:id",
  auth([UserRole.TEACHER]),
  validateRequest(updateCourseAssessmentSchema),
  CAControllers.updateAssessmentData,
);
caRoutes.put(
  "/assessment/:id/marks",
  auth([UserRole.TEACHER]),
  validateRequest(saveAssessmentMarksSchema),
  CAControllers.inputAssessmentMarks,
);

caRoutes.delete(
  "/assessment/:id",
  auth([UserRole.TEACHER]),
  CAControllers.deleteAssessment,
);

export default caRoutes;
