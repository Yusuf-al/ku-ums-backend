import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import { UserRole } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { setAuthCookies } from "../../utils/authCookies";
import { userServices } from "./user.service";
import { IUser, IVerifyEmail } from "./user.interface";

const createUserIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const imageFile = req?.file?.buffer;

    // Staff manage students and teachers; only a super admin adds administrators
    if (
      req.user.role !== UserRole.SUPER_ADMIN &&
      req.body.role !== UserRole.STUDENT &&
      req.body.role !== UserRole.TEACHER
    ) {
      throw AppError.forbidden("Only a super admin can create this user");
    }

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
    const { oldPassword, newPassword } = req.body;

    const tokens = await userServices.changePassword(
      req.user!.id,
      oldPassword as string,
      newPassword as string,
    );
    setAuthCookies(res, tokens);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Password changed successfully",
      // For the mobile app, like login
      data: tokens,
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
  const { email, otp } = (req.body ?? {}) as IVerifyEmail;
  if (typeof email !== "string" || typeof otp !== "string") {
    throw AppError.badRequest("Email and OTP are required");
  }
  const user = await userServices.verifyUserEmail({ email, otp });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "User Email verified successfully",
    data: user,
  });
});

const sendVerificationOTP = catchAsync(async (req: Request, res: Response) => {
  const email = req.body?.email;
  if (!email || typeof email !== "string") {
    throw AppError.badRequest("Email is not provided");
  }
  const user = await userServices.sendVerificationOTP(email);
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
