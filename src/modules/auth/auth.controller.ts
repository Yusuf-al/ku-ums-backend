import { NextFunction, Request, RequestHandler, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { authService } from "./auth.service";
import AppError from "../../errors/AppError";
import { IResetPassword } from "./auth.interface";
import {
  ACCESS_COOKIE_AGE,
  authCookieOptions,
  setAuthCookies,
} from "../../utils/authCookies";

const loginUser = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const payload = req.body;

    const { refreshToken, accessToken } =
      await authService.loginUserService(payload);

    setAuthCookies(res, { accessToken, refreshToken });

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Login successfull",
      data: { refreshToken, accessToken },
    });
  },
);

const refreshToken = catchAsync(async (req: Request, res: Response) => {
  // Browsers send the cookie; the mobile app sends { refreshToken } in the body.
  const refreshToken = req.cookies.refreshToken ?? req.body?.refreshToken;

  const { newAccessToken } = await authService.tokenRefresh(refreshToken);
  res.cookie("accessToken", newAccessToken, {
    ...authCookieOptions(),
    maxAge: ACCESS_COOKIE_AGE,
  });

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "New Access token created",
    data: newAccessToken,
  });
});

const logoutOtherDevices = catchAsync(async (req: Request, res: Response) => {
  const tokens = await authService.logoutOtherDevices(req.user!.id);
  setAuthCookies(res, tokens);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Logged out of all other devices",
    // For the mobile app, like login
    data: tokens,
  });
});

const forgetPassword = catchAsync(async (req: Request, res: Response) => {
  const email = req.body.email;

  if (!email || typeof email !== "string") {
    throw AppError.badRequest("user is not provided");
  }
  const result = await authService.forgotPasswordService(email);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Forget password email sent",
    data: result,
  });
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
  const body: IResetPassword = {
    uid: req.body.uid,
    email: req.body.email,
    otp: req.body.otp,
    password: req.body.password,
  };

  // Strings only: an object would reach the database query as a filter
  const isComplete = [body.uid, body.email, body.otp, body.password].every(
    (value) => typeof value === "string" && value.trim(),
  );
  if (!isComplete) {
    throw AppError.badRequest("Credentials are not provided");
  }

  const result = await authService.resetPasswordService(body);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Password reset successfully",
    data: result,
  });
});

const logoutUser = catchAsync(async (req: Request, res: Response) => {
  res.clearCookie("accessToken", authCookieOptions());
  res.clearCookie("refreshToken", authCookieOptions());

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "User logged out successfully!",
  });
});

const resendOtp = catchAsync(async (req: Request, res: Response) => {
  const userEmail = req.body?.email;
  if (!userEmail || typeof userEmail !== "string") {
    throw AppError.badRequest("Email is not provided");
  }
  const result = await authService.resendOTPservice(userEmail);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "OTP has been resent !",
    data: result,
  });
});

export const authController = {
  loginUser,
  refreshToken,
  logoutOtherDevices,
  forgetPassword,
  resetPassword,
  logoutUser,
  resendOtp,
};
