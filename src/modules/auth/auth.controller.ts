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
  REFRESH_COOKIE_AGE,
} from "../../utils/authCookies";

const loginUser = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const payload = req.body;

    const { refreshToken, accessToken } =
      await authService.loginUserService(payload);

    res.cookie("accessToken", accessToken, {
      ...authCookieOptions(),
      maxAge: ACCESS_COOKIE_AGE,
    });

    res.cookie("refreshToken", refreshToken, {
      ...authCookieOptions(),
      maxAge: REFRESH_COOKIE_AGE,
    });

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

const forgetPassword = catchAsync(async (req: Request, res: Response) => {
  const email = req.body.email;

  if (!email) {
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

  if (!body.email || !body.otp || !body.password || !body.email) {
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
  if (!userEmail) {
    throw AppError.notFound("Email not found");
  }
  await authService.resendOTPservice(userEmail as string);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "OTP has been resent !",
  });
});

export const authController = {
  loginUser,
  refreshToken,
  forgetPassword,
  resetPassword,
  logoutUser,
  resendOtp,
};
