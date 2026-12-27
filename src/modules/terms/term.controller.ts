import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { termService } from "./term.service";
import { termCompletionService } from "./termCompletion.service";
import {
  ICreateTerm,
  ITermRegistrationPayload,
  ITermRegistrationQuery,
  IUpdateTerm,
} from "./term.interface";
import { scopeOf } from "../../utils/disciplineScope";
import httpStatus from "http-status";
import { TermRegistrationStatus } from "../../../generated/prisma/client";

const createNewAcademicTermIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await termService.createAcademicTerm(
      req.body as ICreateTerm,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "New Academic Term created successfully",
      data: result,
    });
  },
);

const updateAcademicTermIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await termService.updateAcademicTerm(
      req.body as IUpdateTerm,
      req.params.id as string,
      req.user.role,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Academic Term updated successfully",
      data: result,
    });
  },
);

const getTermCompletionCheck = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await termCompletionService.getCompletionCheck(
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Term completion check",
      data: result,
    });
  },
);

const completeAcademicTerm = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await termCompletionService.completeTerm(
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Academic term completed successfully",
      data: result,
    });
  },
);

const getAcademicTermFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const role = req.user.role;
    const result = await termService.getAcademicTerm(
      req.params.id as string,
      role as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Academic Terms retrived successfully",
      data: result,
    });
  },
);

const getAllAcademicTermFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const role = req.user.role;

    const result = await termService.getAllAcademicTerm(role as string);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Academic Terms retrived successfully",
      data: result,
    });
  },
);

const getAllATermRegistrations = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await termService.getAllTermRegistrations(
      req.query as ITermRegistrationQuery,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Registrations retrived successfully",
      meta: result.meta,
      data: result.data,
    });
  },
);

const getSingleATermRegistration = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await termService.getSingleTermRegistration(
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Registration retrived successfully",
      data: result,
    });
  },
);

const newTermRegistration = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const studentId = req.user.sid;
    const result = await termService.termRegistration(
      studentId as string,
      req.body as ITermRegistrationPayload,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Registration Completed",
      data: result,
    });
  },
);

const getStudentRegisteredCourseFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const studentId = req.user.sid;

    const result = await termService.getStudentRegisteredCourse(
      studentId as string,
    );
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Registered Courses",
      data: result,
    });
  },
);

const updateRegistrationStatus = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const registrationId = req.params.id;
    const status = req.body.status as TermRegistrationStatus;

    const result = await termService.StudentRegistrationStatusUpdate(
      registrationId as string,
      status,
      scopeOf(req.user),
    );
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: `Registration has been updated to ${status}`,
      data: result,
    });
  },
);

const updateMultipleRegistrationStatus = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { ids, status } = req.body;

    const result = await termService.updateTermRegistrationStatus(
      ids as string | string[],
      status,
      scopeOf(req.user),
    );
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: `Registration has been updated to ${status}`,
      data: result,
    });
  },
);

export const termController = {
  createNewAcademicTermIntoDB,
  updateAcademicTermIntoDB,
  getTermCompletionCheck,
  completeAcademicTerm,
  getAcademicTermFromDB,
  getAllAcademicTermFromDB,
  newTermRegistration,
  getStudentRegisteredCourseFromDB,
  updateRegistrationStatus,
  getAllATermRegistrations,
  getSingleATermRegistration,
  updateMultipleRegistrationStatus,
};
