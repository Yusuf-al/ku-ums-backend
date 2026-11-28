import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";

import { IStaff } from "./sa.interface";
import { superAdminServices } from "./sa.service";

const createStaffIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await superAdminServices.createStaff(req.body as IStaff);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Staff created successfully",
      data: result,
    });
  },
);

// const getStaffData = catchAsync(
//   async (req: Request, res: Response, next: NextFunction) => {
//     const userId = req.user?.id;
//     const result = await userServices.getUserData(userId as string);

//     sendResponse(res, {
//       success: true,
//       statusCode: httpStatus.OK,
//       message: "User Data",
//       data: result,
//     });
//   },
// );

export const superAdminController = {
  createStaffIntoDB,

  //getUserData,
};
