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
  "/:offeredCourseId/assessments/:assessmentId",
  auth([UserRole.TEACHER]),
  quizController.createQuiz,
);

quizRoute.post(
  "/:quizId/questions",
  auth([UserRole.TEACHER]),
  quizController.createManyQuizQuestions,
);

quizRoute.get("/:quizId", auth([UserRole.TEACHER]), quizController.getQuiz);

quizRoute.patch(
  "/:quizId",
  auth([UserRole.TEACHER]),
  quizController.updateQuiz,
);

quizRoute.post(
  "/:quizId/publish",
  auth([UserRole.TEACHER]),
  quizController.publishQuiz,
);

quizRoute.post(
  "/:quizId/close",
  auth([UserRole.TEACHER]),
  quizController.closeQuiz,
);

export default quizRoute;
