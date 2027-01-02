import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { INotificationQuery } from "./notification.interface";
import { notificationServices } from "./notification.service";

const getMyNotificationsFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await notificationServices.getMyNotifications(
      req.user.id,
      req.query as INotificationQuery,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Notifications retrieved successfully",
      data: result,
    });
  },
);

const getUnreadCountFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await notificationServices.getUnreadCount(req.user.id);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Unread notifications counted successfully",
      data: result,
    });
  },
);

const markAsReadIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await notificationServices.markAsRead(
      req.user.id,
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Notification marked as read",
      data: result,
    });
  },
);

const markAllAsReadIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await notificationServices.markAllAsRead(req.user.id);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "All notifications marked as read",
      data: result,
    });
  },
);

const saveDeviceIntoDB = catchAsync(async (req: Request, res: Response) => {
  const result = await notificationServices.saveDevice(req.user.id, req.body);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Alerts are on for this phone",
    data: result,
  });
});

const removeDeviceFromDB = catchAsync(async (req: Request, res: Response) => {
  await notificationServices.removeDevice(req.user.id, req.body.token);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Alerts are off for this phone",
    data: null,
  });
});

export const notificationController = {
  saveDeviceIntoDB,
  removeDeviceFromDB,
  getMyNotificationsFromDB,
  getUnreadCountFromDB,
  markAsReadIntoDB,
  markAllAsReadIntoDB,
};
