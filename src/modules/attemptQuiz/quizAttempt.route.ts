import { Router } from "express";

import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";
import { validateRequest } from "../../middleware/validateRequest";

import { saveAnswerSchema, attemptParams } from "./quizAttempt.validation";

import { QuizAttemptController } from "./quizAttempt.controller";

const quizAttemptRoute = Router();

// Get available quizzes for an offered course
quizAttemptRoute.get(
  "/offered-courses/:offeredCourseId",
  auth([UserRole.STUDENT]),
  QuizAttemptController.availableQuizzes,
);

// Get quiz details
quizAttemptRoute.get(
  "/quizzes/:quizId",
  auth([UserRole.STUDENT]),
  QuizAttemptController.studentQuiz,
);

// The student's own answers, after the quiz is closed
quizAttemptRoute.get(
  "/quizzes/:quizId/my-answers",
  auth([UserRole.STUDENT]),
  QuizAttemptController.myAnswers,
);

// Start a quiz attempt
quizAttemptRoute.post(
  "/quizzes/:quizId/start",
  auth([UserRole.STUDENT]),
  QuizAttemptController.startQuizAttempt,
);

// Resume an existing quiz attempt
quizAttemptRoute.get(
  "/attempts/:attemptId",
  auth([UserRole.STUDENT]),
  //   validateRequest(attemptParams, "params"),
  QuizAttemptController.resumeQuizAttempt,
);

// Save or update an answer
quizAttemptRoute.put(
  "/attempts/:attemptId/answers/:questionId",
  auth([UserRole.STUDENT]),
  //   validateRequest(saveAnswerSchema, "body"),
  QuizAttemptController.saveQuizAnswer,
);

// Submit quiz attempt
quizAttemptRoute.post(
  "/attempts/:attemptId/submit",
  auth([UserRole.STUDENT]),
  //   validateRequest(attemptParams, "params"),
  QuizAttemptController.submitQuizAttempt,
);

export default quizAttemptRoute;
