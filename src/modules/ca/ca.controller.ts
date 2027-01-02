import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import { quizReviewServices } from "../attemptQuiz/quizReview.service";
import { CAServices } from "./ca.service";
import { IMarkInput, IUpdateCourseAssessment } from "./ca.interface";

const getAssessmentData = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    await CAServices.assertCanReadMarks(req.params.id as string, req.user);
    const result = await CAServices.getAssessmentData(req.params.id as string);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Assesment data",
      data: result,
    });
  },
);
/** One student's answer sheet of a quiz */
const getQuizAnswers = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    await CAServices.assertCanReadMarks(req.params.id as string, req.user);
    const result = await quizReviewServices.getStudentAnswers(
      req.params.id as string,
      req.params.studentId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz answers retrieved successfully",
      data: result,
    });
  },
);

/** How the class answered each question of a quiz */
const getQuizSummary = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    await CAServices.assertCanReadMarks(req.params.id as string, req.user);
    const result = await quizReviewServices.getQuestionSummary(
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Quiz summary retrieved successfully",
      data: result,
    });
  },
);

const getTeacherAssessmentsData = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user.id;

    const result = await CAServices.getTeacherCreatedAssignments(
      userId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Teacher Assesments data",
      data: result,
    });
  },
);

const updateAssessmentData = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CAServices.updateAssessmentData(
      req.params.id as string,
      req.body as IUpdateCourseAssessment,
      req.user.tid as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Assesment data updated successfully",
      data: result,
    });
  },
);

const inputAssessmentMarks = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const assessmentId = req.params.id;
    const { marks } = req.body;

    const result = await CAServices.inputCourseAseesmentMarks(
      assessmentId as string,
      marks as IMarkInput[],
      req.user.tid as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Assesment data updated successfully",
      data: result,
    });
  },
);

const deleteAssessment = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CAServices.deleteAssessment(
      req.params.id as string,
      req.user.tid as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Assessment deleted successfully",
      data: result,
    });
  },
);

export const CAControllers = {
  getAssessmentData,
  getQuizAnswers,
  getQuizSummary,
  updateAssessmentData,
  inputAssessmentMarks,
  getTeacherAssessmentsData,
  deleteAssessment,
};
