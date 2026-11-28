import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import { CommonService } from "./common.service";

const createAcademicBuildingIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CommonService.createAcademicBuilding(req.body);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Academic building created successfully",
      data: result,
    });
  },
);

const createAcademicBuildingMany = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CommonService.createManyAcademicBuildings(req.body);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Academic buildings created successfully",
      data: result,
    });
  },
);

const updateAcademicBuilding = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CommonService.updateAcademicBuilding(
      req.params.id as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Academic building updated successfully",
      data: result,
    });
  },
);

const createManyClassrooms = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CommonService.createManyClassrooms(req.body);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Classrooms created successfully",
      data: result,
    });
  },
);
const createClassroom = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CommonService.createClassroom(req.body);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Classroom created successfully",
      data: result,
    });
  },
);

const updateClassroom = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CommonService.updateClassroom(
      req.params.id as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Classroom Updated successfully",
      data: result,
    });
  },
);

const getAllBuildings = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CommonService.getAllBuildings();

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Academic buildings retrieved successfully.",
      data: result,
    });
  },
);

const asString = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const getAllClassrooms = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await CommonService.getAllClassrooms({
      buildingId: asString(req.query.buildingId),
      roomType: asString(req.query.roomType),
      status: asString(req.query.status),
      floorNo: asString(req.query.floorNo),
    });

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Classrooms retrieved successfully.",
      data: result,
    });
  },
);

export const commonController = {
  updateClassroom,
  getAllClassrooms,
  getAllBuildings,
  createAcademicBuildingIntoDB,
  createAcademicBuildingMany,
  createClassroom,
  createManyClassrooms,
  updateAcademicBuilding,
};
