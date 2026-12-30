import bcrypt from "bcryptjs";
import config from "../../config";
import { prisma } from "../../lib/prisma";
import { JwtPayload } from "jsonwebtoken";
import {
  isTokenCurrent,
  jwtUtils,
  makeAccessToken,
  makeAuthTokens,
  userInclude,
} from "../../utils/jwt";
import { disconnectUser } from "../../socket/socket.emitter";
import { verifyPassword } from "../../utils/password";
import AppError from "../../errors/AppError";

import { UserStatus } from "../../../generated/prisma/client";
import { Ilogin, IResetPassword } from "./auth.interface";
import { transpoter } from "../../lib/nodemailer";
import { checkUser } from "../../utils/checkUser";
import { otpUtils } from "../../utils/otp";
import { forgetEmailSendEmailTemplates } from "../../utils/emailTamplates";

const loginUserService = async (payload: Ilogin) => {
  const { uid, email, password } = payload;

  if (!uid && !email) {
    throw AppError.badRequest("uid or email is required");
  }

  const user = await prisma.user.findFirst({
    where: uid ? { uid } : { email },
    include: userInclude,
  });

  if (!user || !user.passwordHash) {
    throw AppError.unauthorized("Invalid credentials");
  }

  // Also for a first login: the initial password has to match too
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw AppError.unauthorized("Invalid credentials");
  }

  if (user.status === UserStatus.SUSPENDED) {
    throw AppError.forbidden(
      "Your account has been SUSPENDED. Contact support.",
    );
  }

  return makeAuthTokens(user);
};

// ---------- refresh ----------

const tokenRefresh = async (token: string) => {
  const result = jwtUtils.verifyToken(token, config.jwt_refresh_secret);

  if (!result.success || !result.token) {
    throw AppError.unauthorized("Invalid refresh token");
  }

  const { id } = result.token as JwtPayload;

  const user = await prisma.user.findUnique({
    where: { id },
    include: userInclude,
  });

  if (!user) {
    throw AppError.unauthorized("User not found");
  }

  if (!isTokenCurrent(result.token, user)) {
    throw AppError.unauthorized("You were logged out. Please login again");
  }

  if (user.status === UserStatus.SUSPENDED) {
    throw AppError.forbidden(
      "Your account has been SUSPENDED. Contact support.",
    );
  }

  return { newAccessToken: makeAccessToken(user) };
};

/**
 * Makes every token of this user invalid and returns new ones for the device
 * that asked, so only that device stays logged in.
 */
const logoutOtherDevices = async (userId: string) => {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } },
    include: userInclude,
  });

  await disconnectUser(userId);

  return makeAuthTokens(user);
};

/** Emails a reset code. "Forgot password" and "Resend" share one waiting time. */
const sendResetOtp = async (email: string) => {
  const user = await prisma.user.findUnique({
    where: {
      email: email.trim().toLowerCase(),
    },
  });

  if (!user) {
    throw AppError.notFound("User account not found");
  }

  const { uid } = user;
  if (!uid) {
    throw AppError.forbidden(
      "Please complete your profile before resetting your password.",
    );
  }

  return otpUtils.sendOtp("password-reset-otp", user.email, (otp) =>
    transpoter.sendMail({
      from: config.email_sender,
      to: user.email,
      subject: "Reset Password",
      html: forgetEmailSendEmailTemplates(otp, user.name, uid),
    }),
  );
};

const forgotPasswordService = async (email: string) => {
  const { retryAfter } = await sendResetOtp(email);

  return {
    message: "A password reset OTP has been sent to your email address.",
    retryAfter,
  };
};

const resetPasswordService = async (payload: IResetPassword) => {
  // The code is saved under the lowercase address
  const email = payload.email.trim().toLowerCase();

  const isUserExist = await prisma.user.findFirst({
    where: {
      uid: payload.uid,
      email,
    },
  });

  if (!isUserExist) {
    throw AppError.notFound(`User not found with this ${payload.uid}`);
  }

  // const user = await checkUser(isUserExist.id, isUserExist.uid as string);

  await otpUtils.useOtp("password-reset-otp", email, payload.otp);

  const hashedPassword = await bcrypt.hash(
    payload.password,
    Number(config.bcrypt_salt_round),
  );

  await prisma.user.update({
    where: {
      email: isUserExist.email,
      uid: isUserExist.uid as string,
    },
    data: {
      passwordHash: hashedPassword,
      // Whoever knew the old password is logged out
      tokenVersion: { increment: 1 },
    },
  });

  await disconnectUser(isUserExist.id);

  return {
    message: "Password has been changed successully",
  };
};

const resendOTPservice = (email: string) => sendResetOtp(email);

export const authService = {
  loginUserService,
  tokenRefresh,
  logoutOtherDevices,
  forgotPasswordService,
  resetPasswordService,
  resendOTPservice,
};
