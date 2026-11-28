import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import { userServices } from "./user.service";
import { IUser, IVerifyEmail } from "./user.interface";

const createUserIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const imageFile = req?.file?.buffer;

    const payload: IUser = {
      email: req.body.email,
      name: req.body.name,
      phone: req.body.phone,
      role: req.body.role,
      passwordHash: req.body.passwordHash,
      profileImage: imageFile,
    };

    const result = await userServices.createUser(payload as IUser);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "User created successfully",
      data: result,
    });
  },
);

const changeUserPassword = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { oldPassword, newPassword, email } = req.body;

    const result = await userServices.changePassword(
      oldPassword as string,
      newPassword as string,
      email as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "User created successfully",
      data: result,
    });
  },
);

const getUserData = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user?.id;
    const result = await userServices.getUserData(userId as string);
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "User Data",
      data: result,
    });
  },
);

const verifyEmailByOTP = catchAsync(async (req: Request, res: Response) => {
  const user = await userServices.verifyUserEmail(req.body as IVerifyEmail);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "User Email verified successfully",
    data: user,
  });
});

const sendVerificationOTP = catchAsync(async (req: Request, res: Response) => {
  const user = await userServices.sendVerificationOTP(req.body.email as string);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Email verification OTP has been sent successfully",
    data: user,
  });
});

export const userController = {
  createUserIntoDB,
  changeUserPassword,
  getUserData,
  verifyEmailByOTP,
  sendVerificationOTP,
};
