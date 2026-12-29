import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { requireDiscipline } from "../../utils/profileAccess";
import { sendResponse } from "../../utils/sendResponse";
import { dashboardService } from "./dashboard.service";

const getStaffDashboard = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await dashboardService.getStaffDashboard(
      req.user.id,
      requireDiscipline(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Dashboard retrieved successfully",
      data: result,
    });
  },
);

const getSuperAdminDashboard = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await dashboardService.getSuperAdminDashboard(req.user.id);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Dashboard retrieved successfully",
      data: result,
    });
  },
);

export const dashboardController = {
  getStaffDashboard,
  getSuperAdminDashboard,
};
