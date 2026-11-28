import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import * as s from "./quiz.service";

const quizcreate = catchAsync(async (req, res) => sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Created",
    data: await s.createQuiz(
      req.params.offeredCourseId as string,
      req.params.assessmentId as string,
      req.user.id,
      req.body,
    ),
  }),
);

const quizget = catchAsync(async (req, res) =>
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Retrieved",
    data: await s.getQuiz(req.params.quizId as string, req.user.id),
  }),
);

const quizupdate = catchAsync(async (req, res) =>
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Updated",
    data: await s.updateQuiz(
      req.params.quizId as string,
      req.user.id,
      req.body,
    ),
  }),
);

const quizpublish = catchAsync(async (req, res) =>
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Published",
    data: await s.publishQuiz(req.params.quizId as string, req.user.id),
  }),
);

const quizclose = catchAsync(async (req, res) =>
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Closed",
    data: await s.closeQuiz(req.params.quizId as string, req.user.id),
  }),
);

export const quizController = {
  quizcreate,
  quizclose,
  quizpublish,
  quizupdate,
  quizget,
};
