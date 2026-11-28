import { Router } from "express";

import {
  createQuizSchema,
  updateQuizSchema,
  createQuizParamsSchema,
  quizIdSchema,
} from "./quiz.validation";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";
import { validateRequest } from "../../middleware/validateRequest";
import { quizController } from "./quiz.controller";

const quizRoute = Router();
quizRoute.post(
  "/offered-courses/:offeredCourseId/assessments/:assessmentId",
  auth([UserRole.TEACHER]),
  quizController.quizcreate,
);
quizRoute.get("/:quizId", auth([UserRole.TEACHER]), quizController.quizget);
quizRoute.patch(
  "/:quizId",
  auth([UserRole.TEACHER]),
  quizController.quizupdate,
);
quizRoute.post(
  "/:quizId/publish",
  auth([UserRole.TEACHER]),
  quizController.quizpublish,
);
quizRoute.post(
  "/:quizId/close",
  auth([UserRole.TEACHER]),
  quizController.quizclose,
);
export default quizRoute;
