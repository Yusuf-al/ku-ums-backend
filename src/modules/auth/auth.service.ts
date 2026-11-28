import bcrypt from "bcryptjs";
import config from "../../config";
import { prisma } from "../../lib/prisma";
import { JwtPayload, SignOptions } from "jsonwebtoken";
import crypto from "crypto";
import { getPayload, jwtUtils, makeToken, userInclude } from "../../utils/jwt";
import AppError from "../../errors/AppError";

import { UserStatus } from "../../../generated/prisma/client";
import { Ilogin, IResetPassword } from "./auth.interface";
import { transpoter } from "../../lib/nodemailer";
import { redisClient } from "../../lib/redis";
import { checkUser } from "../../utils/checkUser";
import { forgetEmailSendEmailTemplates } from "../../utils/emailTamplates";

// const loginUserService = async (payload: Ilogin) => {
//   const { uid, email, password } = payload;

//   // 1. Need at least one of them
//   if (!uid && !email) {
//     throw AppError.badRequest("uid or email is required");
//   }

//   // 2. Find the user (use uid if given, otherwise email)
//   const user = await prisma.user.findFirst({
//     where: uid ? { uid } : { email },
//     include: {
//       student: {
//         select: {
//           admissionSession: true,
//           discipline: { select: { name: true } },
//         },
//       },
//       staffProfile: {
//         select: {
//           discipline: { select: { name: true } },
//           school: { select: { name: true } },
//         },
//       },
//     },
//   });

//   // 3. Check password
//   if (!user || !user.passwordHash) {
//     throw AppError.unauthorized("Invalid credentials");
//   }

//   const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
//   if (!isPasswordValid) {
//     throw AppError.unauthorized("Invalid credentials");
//   }

//   // 4. Check status
//   if (user.status === UserStatus.SUSPENDED) {
//     throw AppError.forbidden(
//       "Your account has been SUSPENDED. Contact support.",
//     );
//   }

//   // 5. Create tokens based on role
//   if (user.role === UserRole.STUDENT && user.student) {
//     return createTokens({
//       uid: user.uid as string,
//       name: user.name,
//       discipline: user.student.discipline.name,
//       admissionSession: user.student.admissionSession!,
//       role: user.role,
//     });
//   }

//   if (user.role === UserRole.STAFF && user.staffProfile) {
//     return createTokens({
//       id: user.id,
//       name: user.name,
//       discipline: user.staffProfile.discipline.name,
//       school: user.staffProfile.school.name,
//       role: user.role,
//     });
//   }

//   throw AppError.forbidden("This account cannot log in");
// };

// const tokenRefresh = async (token: string) => {
//   const refreshTokenData = jwtUtils.verifyToken(
//     token,
//     config.jwt_refresh_secret,
//   );

//   if (!refreshTokenData.success || !refreshTokenData.token) {
//     throw AppError.unauthorized(
//       refreshTokenData.error ?? "Invalid refresh token",
//     );
//   }

//   const { id } = refreshTokenData.token as JwtPayload;

//   const user = await prisma.user.findUniqueOrThrow({
//     where: {
//       id,
//     },
//   });

//   if (user.status === UserStatus.SUSPENDED) {
//     throw AppError.forbidden(
//       "Your account has been Suspended. Contact support.",
//     );
//   }

//   const jwtPayload = {
//     id: user.id,
//     name: user.name,
//     email: user.email,
//     role: user.role,
//   };

//   const newAccessToken = jwtUtils.createToken(
//     jwtPayload,
//     config.jwt_access_secret,
//     config.jwt_access_expires_in as SignOptions,
//   );

//   return { newAccessToken };
// };

// ---------- helpers ----------

// ---------- login ----------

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

  if (user.isFirstPasswordChanged === true) {
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw AppError.unauthorized("Invalid credentials");
    }
  }

  if (user.status === UserStatus.SUSPENDED) {
    throw AppError.forbidden(
      "Your account has been SUSPENDED. Contact support.",
    );
  }

  const jwtPayload = getPayload(user);

  return {
    accessToken: makeToken(
      jwtPayload,
      config.jwt_access_secret,
      config.jwt_access_expires_in,
    ),
    refreshToken: makeToken(
      jwtPayload,
      config.jwt_refresh_secret,
      config.jwt_refresh_expires_in,
    ),
  };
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

  if (user.status === UserStatus.SUSPENDED) {
    throw AppError.forbidden(
      "Your account has been SUSPENDED. Contact support.",
    );
  }

  const newAccessToken = makeToken(
    getPayload(user),
    config.jwt_access_secret,
    config.jwt_access_expires_in,
  );

  return { newAccessToken };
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
    },
  });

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
  forgotPasswordService,
  resetPasswordService,
  resendOTPservice,
};
