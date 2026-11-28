import { NextFunction, Request, RequestHandler, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { authService } from "./auth.service";
import AppError from "../../errors/AppError";
import { IResetPassword } from "./auth.interface";
import config from "../../config";

const loginUser = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const payload = req.body;

    const { refreshToken, accessToken } =
      await authService.loginUserService(payload);

    res.cookie("accessToken", accessToken, {
      httpOnly: true,
      secure: config.node_env === "development" ? false : true,
      sameSite: config.node_env === "development" ? "lax" : "none",
      maxAge: 1000 * 60 * 60 * 24,
    });

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: config.node_env === "development" ? false : true,
      sameSite: config.node_env === "development" ? "lax" : "none",
      maxAge: 1000 * 60 * 60 * 24 * 7,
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
  const refreshToken = req.cookies.refreshToken;

  const { newAccessToken } = await authService.tokenRefresh(refreshToken);
  res.cookie("accessToken", newAccessToken, {
    httpOnly: true,
    secure: config.node_env === "development" ? false : true,
    sameSite: config.node_env === "development" ? "lax" : "none",
    maxAge: 1000 * 60 * 60 * 24, // 1 day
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
  const isProduction = config.node_env === "production";
  const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? ("none" as const) : ("lax" as const),
    path: "/",
  };

  res.clearCookie("accessToken", cookieOptions);
  res.clearCookie("refreshToken", cookieOptions);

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
