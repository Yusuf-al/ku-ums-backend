import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import { schoolServices } from "./school.service";
import { ISchool, IUpdateSchool } from "./school.interface";

const createSchoolIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await schoolServices.createSchool(req.body as ISchool);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "School created successfully",
      data: result,
    });
  },
);

const getAllSchoolFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await schoolServices.getAllSchool();

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "All School retrived successfully",
      data: result,
    });
  },
);

const createManySchoolIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await schoolServices.createManySchools(
      req.body as ISchool[],
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Schools created successfully",
      data: result,
    });
  },
);

const updateSchoolIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await schoolServices.updateSchool(
      req.params.id as string,
      req.body as IUpdateSchool,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "School updated successfully",
      data: result,
    });
  },
);

const getSchoolProfileFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await schoolServices.getSchoolProfile(
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "School profile retrieved successfully",
      data: result,
    });
  },
);

const assignDeanIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await schoolServices.assignDean(
      req.params.id as string,
      req.body.teacherId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "School dean appointed successfully",
      data: result,
    });
  },
);

const removeDeanFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await schoolServices.removeDean(req.params.id as string);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "School dean removed successfully",
      data: result,
    });
  },
);

export const schoolController = {
  createSchoolIntoDB,
  getAllSchoolFromDB,
  createManySchoolIntoDB,
  updateSchoolIntoDB,
  getSchoolProfileFromDB,
  assignDeanIntoDB,
  removeDeanFromDB,
};
