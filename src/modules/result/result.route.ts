// courseResult.route.ts
import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";

import { CourseResultController } from "./result.controller";
import { CourseResultValidation } from "./result.validation";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";

const courseResultRoutes = Router();

courseResultRoutes.get(
  "/:offeredCourseId/my-result",
  auth([UserRole.STUDENT]),
  CourseResultController.myCourseResult,
);

courseResultRoutes.post(
  "/:offeredCourseId/results/generate",
  auth([UserRole.TEACHER]),
  //   validateRequest(CourseResultValidation.generateCourseResultValidationSchema),
  CourseResultController.generateCourseResults,
);

courseResultRoutes.post(
  "/:offeredCourseId/results/finalize",
  auth([UserRole.TEACHER]),
  validateRequest(CourseResultValidation.finalizeCourseResultValidationSchema),
  CourseResultController.finalizeCourseResults,
);

courseResultRoutes.get(
  "/:offeredCourseId/results",
  auth([UserRole.TEACHER]),
  CourseResultController.listCourseResults,
);

courseResultRoutes.get(
  "/:offeredCourseId/students/:studentId/result",
  auth([UserRole.TEACHER]),
  CourseResultController.getStudentCourseResult,
);

export default courseResultRoutes;
