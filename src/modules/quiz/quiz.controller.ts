import { Request, Response, NextFunction } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { quizQuestionSchema, quizQuestionsSchema } from "./quiz.validation";
import { quizServices } from "./quiz.service";

const createQuiz = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizServices.createQuiz(
      req.params.offeredCourseId as string,
      req.params.assessmentId as string,
      req.user.tid,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Quiz created successfully",
      data: result,
    });
  },
);

const getQuiz = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizServices.getQuiz(
      req.params.quizId as string,
      req.user.tid,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz retrieved successfully",
      data: result,
    });
  },
);

const updateQuiz = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizServices.updateQuiz(
      req.params.quizId as string,
      req.user.tid,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz updated successfully",
      data: result,
    });
  },
);

const publishQuiz = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizServices.publishQuiz(
      req.params.quizId as string,
      req.user.tid,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz published successfully",
      data: result,
    });
  },
);

const closeQuiz = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizServices.closeQuiz(
      req.params.quizId as string,
      req.user.tid,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz closed successfully",
      data: result,
    });
  },
);

const createManyQuizQuestions = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizServices.createManyQuizQuestions(
      req.params.quizId as string,
      req.user.tid,
      quizQuestionsSchema.parse(req.body),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Quiz questions created successfully",
      data: result,
    });
  },
);

const updateQuizQuestion = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await quizServices.updateQuizQuestion(
      req.params.quizId as string,
      req.params.questionId as string,
      req.user.tid,
      quizQuestionSchema.parse(req.body),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz question updated successfully",
      data: result,
    });
  },
);

export const quizController = {
  createQuiz,
  getQuiz,
  updateQuiz,
  publishQuiz,
  closeQuiz,
  createManyQuizQuestions,
  updateQuizQuestion,
};
