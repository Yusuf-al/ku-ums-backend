import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import { disciplineServices } from "./discipline.service";
import {
  ICreateDiscipline,
  IDiscipline,
  IUpdateDiscipline,
} from "./discipline.interface";

const createDisciplineIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await disciplineServices.createDiscipline(
      req.body as ICreateDiscipline,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Discipline created successfully",
      data: result,
    });
  },
);

const getAllDisciplineFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await disciplineServices.getAllDiscipline();

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "All Discipline retrived successfully",
      data: result,
    });
  },
);

const createManyDisciplineIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await disciplineServices.createManyDisciplines(
      req.body as IDiscipline[],
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Disciplines created successfully",
      data: result,
    });
  },
);

const updateDisciplineIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await disciplineServices.updateDiscipline(
      req.params.id as string,
      req.body as IUpdateDiscipline,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Discipline updated successfully",
      data: result,
    });
  },
);

const getDisciplineProfileFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await disciplineServices.getDisciplineProfile(
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Discipline profile retrieved successfully",
      data: result,
    });
  },
);

const assignHeadIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await disciplineServices.assignHead(
      req.params.id as string,
      req.body.teacherId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Discipline head appointed successfully",
      data: result,
    });
  },
);

const removeHeadFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await disciplineServices.removeHead(req.params.id as string);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Discipline head removed successfully",
      data: result,
    });
  },
);

export const disciplineController = {
  createDisciplineIntoDB,
  getAllDisciplineFromDB,
  createManyDisciplineIntoDB,
  updateDisciplineIntoDB,
  getDisciplineProfileFromDB,
  assignHeadIntoDB,
  removeHeadFromDB,
};
