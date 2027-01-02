import { Router } from "express";

import { createQuizSchema, updateQuizSchema } from "./quiz.validation";

import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";
import { validateRequest } from "../../middleware/validateRequest";
import { quizController } from "./quiz.controller";

const quizRoute = Router();

quizRoute.post(
  "/:offeredCourseId/assessments/:assessmentId",
  auth([UserRole.TEACHER]),
  validateRequest(createQuizSchema),
  quizController.createQuiz,
);

quizRoute.get("/:quizId", auth([UserRole.TEACHER]), quizController.getQuiz);

quizRoute.post(
  "/:quizId/questions",
  auth([UserRole.TEACHER]),
  quizController.createManyQuizQuestions,
);

quizRoute.patch(
  "/:quizId",
  auth([UserRole.TEACHER]),
  validateRequest(updateQuizSchema),
  quizController.updateQuiz,
);

quizRoute.patch(
  "/:quizId/questions/:questionId",
  auth([UserRole.TEACHER]),
  quizController.updateQuizQuestion,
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
