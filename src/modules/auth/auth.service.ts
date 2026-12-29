import bcrypt from "bcryptjs";
import config from "../../config";
import { prisma } from "../../lib/prisma";
import { JwtPayload } from "jsonwebtoken";
import crypto from "crypto";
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
import { redisClient } from "../../lib/redis";
import { checkUser } from "../../utils/checkUser";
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

const forgotPasswordService = async (email: string) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: {
      email: normalizedEmail,
    },
  });

  if (!user) {
    throw AppError.notFound("User account not found");
  }

  if (!user.uid) {
    throw AppError.forbidden(
      "Please complete your profile before resetting your password.",
    );
  }

  // Apply your existing account-status and verification checks.
  // await checkUser(user.id, user.uid);

  const expiresIn = 5 * 60;
  const otpKey = `password-reset-otp:${user.email}`;
  const otpValue = crypto.randomInt(100000, 1000000).toString();

  await redisClient.set(otpKey, otpValue, {
    expiration: {
      type: "EX",
      value: expiresIn,
    },
  });

  try {
    const html = forgetEmailSendEmailTemplates(otpValue, user.name, user.uid);

    await transpoter.sendMail({
      from: config.email_sender,
      to: user.email,
      subject: "Reset Password",
      html,
    });
  } catch (error) {
    await redisClient.del(otpKey);
    throw error;
  }

  return {
    message: "A password reset OTP has been sent to your email address.",
  };
};

const resetPasswordService = async (payload: IResetPassword) => {
  const isUserExist = await prisma.user.findFirst({
    where: {
      uid: payload.uid,
      email: payload.email,
    },
  });

  if (!isUserExist) {
    throw AppError.notFound(`User not found with this ${payload.uid}`);
  }

  // const user = await checkUser(isUserExist.id, isUserExist.uid as string);

  const hashedPassword = await bcrypt.hash(
    payload.password,
    Number(config.bcrypt_salt_round),
  );

  const otpKey = `password-reset-otp:${payload.email}`;

  const redisOtp = await redisClient.get(otpKey);

  if (!redisOtp) {
    throw AppError.badRequest("Invalid OTP");
  }

  if (redisOtp.trim() !== payload.otp.trim()) {
    throw AppError.badRequest("OTP does not match");
  }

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

  await redisClient.del(otpKey);

  return {
    message: "Password has been changed successully",
  };
};

const resendOTPservice = async (email: string) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: {
      email: normalizedEmail,
    },
  });

  const expiresIn = 5 * 60;
  const otpKey = `password-reset-otp:${user!.email}`;

  await redisClient.del(otpKey);

  const otpValue = crypto.randomInt(100000, 1000000).toString();

  await redisClient.set(otpKey, otpValue, {
    expiration: {
      type: "EX",
      value: expiresIn,
    },
  });

  const html = forgetEmailSendEmailTemplates(
    otpValue,
    "User",
    user?.uid as string,
  );
  await transpoter.sendMail({
    from: config.email_sender,
    to: email,
    subject: "Resend OTP",
    html,
  });

  return "OTP Send";
};

export const authService = {
  loginUserService,
  tokenRefresh,
  logoutOtherDevices,
  forgotPasswordService,
  resetPasswordService,
  resendOTPservice,
};
