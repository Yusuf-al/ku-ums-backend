import { Request, Response, NextFunction } from "express";
import httpStatus from "http-status";

import { quizAttemptServices } from "./quizAttempt.service";
import { quizReviewServices } from "./quizReview.service";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";

// Get available quizzes for a student
const availableQuizzes = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizAttemptServices.getAvailableQuizzes(
      req.user.sid,
      req.params.offeredCourseId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Available Quizzes Retrieved Successfully",
      data: result,
    });
  },
);

// Get quiz details for a student
const studentQuiz = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizAttemptServices.getStudentQuiz(
      req.user.sid,
      req.params.quizId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz Retrieved Successfully",
      data: result,
    });
  },
);

// Start a quiz attempt
const startQuizAttempt = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizAttemptServices.startQuizAttempt(
      req.user.sid,
      req.params.quizId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Quiz Attempt Started Successfully",
      data: result,
    });
  },
);

// Save or update quiz answer
const saveQuizAnswer = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizAttemptServices.saveQuizAnswer(
      req.user.sid,
      req.params.attemptId as string,
      req.params.questionId as string,
      req.body.selectedOptionIds,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz Answer Saved Successfully",
      data: result,
    });
  },
);

// Resume an existing quiz attempt
const resumeQuizAttempt = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizAttemptServices.resumeQuizAttempt(
      req.user.sid,
      req.params.attemptId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz Attempt Retrieved Successfully",
      data: result,
    });
  },
);

// Submit quiz attempt
const submitQuizAttempt = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizAttemptServices.submitQuizAttempt(
      req.user.sid,
      req.params.attemptId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz Submitted Successfully",
      data: result,
    });
  },
);

// The student's own answers, after the quiz is closed
const myAnswers = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizReviewServices.getMyAnswers(
      req.user.sid,
      req.params.quizId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz answers retrieved successfully",
      data: result,
    });
  },
);

export const QuizAttemptController = {
  availableQuizzes,
  studentQuiz,
  startQuizAttempt,
  saveQuizAnswer,
  resumeQuizAttempt,
  submitQuizAttempt,
  myAnswers,
};
