import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { IReviewer, IReviewQuery } from "./resultReview.interface";
import { resultReviewService } from "./resultReview.service";

const reviewerOf = (req: Request): IReviewer => ({
  userId: req.user.id,
  role: req.user.role,
  disciplineId: req.user.disciplineId,
});

/** Repeated parameters arrive as arrays; only plain text is a filter */
const textQuery = (req: Request): Record<string, string | undefined> =>
  Object.fromEntries(
    Object.entries(req.query).filter(([, value]) => typeof value === "string"),
  ) as Record<string, string>;

const getOverview = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await resultReviewService.getOverview(
      req.params.termId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Result review overview retrieved successfully",
      data: result,
    });
  },
);

const getDisciplineReview = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { disciplineId, ...query } = textQuery(req);
    const result = await resultReviewService.getDisciplineReview(
      reviewerOf(req),
      req.params.termId as string,
      disciplineId,
      query as IReviewQuery,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Discipline results retrieved successfully",
      data: result,
    });
  },
);

const approveStudent = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await resultReviewService.approveStudent(
      reviewerOf(req),
      req.params.termId as string,
      req.params.enrollmentId as string,
      req.body.remarks,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student result approved",
      data: result,
    });
  },
);

const returnStudent = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await resultReviewService.returnStudent(
      reviewerOf(req),
      req.params.termId as string,
      req.params.enrollmentId as string,
      req.body.resultIds,
      req.body.remarks,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Result returned to the teacher",
      data: result,
    });
  },
);

const submitDiscipline = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await resultReviewService.submitDiscipline(
      reviewerOf(req),
      req.params.termId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Discipline results submitted to the super admin",
      data: result,
    });
  },
);

const approveAndSubmitDiscipline = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await resultReviewService.approveAndSubmitDiscipline(
      reviewerOf(req),
      req.params.termId as string,
      req.body.reviewToken,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "All results approved and submitted to the super admin",
      data: result,
    });
  },
);

const returnDiscipline = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await resultReviewService.returnDiscipline(
      reviewerOf(req),
      req.params.termId as string,
      req.params.disciplineId as string,
      req.body.remarks,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Results returned to the discipline",
      data: result,
    });
  },
);

export const resultReviewController = {
  getOverview,
  getDisciplineReview,
  approveStudent,
  returnStudent,
  submitDiscipline,
  approveAndSubmitDiscipline,
  returnDiscipline,
};
