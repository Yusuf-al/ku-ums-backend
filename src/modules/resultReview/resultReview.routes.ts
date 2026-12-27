import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { resultReviewController } from "./resultReview.controller";
import { resultReviewValidation } from "./resultReview.validation";

const resultReviewRoutes = Router();

// SUPER_ADMIN: completion status per discipline
resultReviewRoutes.get(
  "/terms/:termId/overview",
  auth([UserRole.SUPER_ADMIN]),
  resultReviewController.getOverview,
);

// STAFF: own discipline. SUPER_ADMIN: ?disciplineId=, once everyone submitted
resultReviewRoutes.get(
  "/terms/:termId",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  resultReviewController.getDisciplineReview,
);

// STAFF: decide student by student
resultReviewRoutes.patch(
  "/terms/:termId/students/:enrollmentId/approve",
  auth([UserRole.STAFF]),
  validateRequest(resultReviewValidation.approveStudentSchema),
  resultReviewController.approveStudent,
);

resultReviewRoutes.patch(
  "/terms/:termId/students/:enrollmentId/return",
  auth([UserRole.STAFF]),
  validateRequest(resultReviewValidation.returnStudentSchema),
  resultReviewController.returnStudent,
);

// STAFF: hand the discipline over
resultReviewRoutes.post(
  "/terms/:termId/submit",
  auth([UserRole.STAFF]),
  resultReviewController.submitDiscipline,
);

// STAFF: approve everyone and hand the discipline over in one step (current term)
resultReviewRoutes.post(
  "/terms/:termId/approve-and-submit",
  auth([UserRole.STAFF]),
  validateRequest(resultReviewValidation.approveAndSubmitSchema),
  resultReviewController.approveAndSubmitDiscipline,
);

// SUPER_ADMIN: hand it back
resultReviewRoutes.patch(
  "/terms/:termId/disciplines/:disciplineId/return",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(resultReviewValidation.returnDisciplineSchema),
  resultReviewController.returnDiscipline,
);

export default resultReviewRoutes;
