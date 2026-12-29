import config from "../../config";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { IUser, IVerifyEmail } from "./user.interface";
import { makeAuthTokens, userInclude } from "../../utils/jwt";
import { disconnectUser } from "../../socket/socket.emitter";
import { getHeadedDiscipline } from "../../utils/leadership";
import { hashPassword, verifyPassword } from "../../utils/password";
import { transpoter } from "../../lib/nodemailer";
import { redisClient } from "../../lib/redis";
import crypto from "crypto";
import {
  emailVerificationOtpTemplate,
  emailVerificationSuccessTemplate,
} from "../../utils/emailTamplates";
import { cloudinary } from "../../lib/cloudinary";
import { UploadApiResponse } from "cloudinary";

const createUser = async (payload: IUser) => {
  const { name, email, phone, profileImage, role, passwordHash } = payload;

  const isUserExist = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (isUserExist)
    throw AppError.conflict("User with this email already exist");

  if (!passwordHash) throw AppError.badRequest("Password is required");

  const cloudinaryResult = await new Promise<UploadApiResponse>(
    (resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            resource_type: "auto",
          },

          async (error, result) => {
            if (error) return reject(error);
            if (!result) {
              return reject(new Error("No result from cloudinary"));
            }
            resolve(result);
          },
        )
        .end(profileImage);
    },
  );

  const imageUrl = cloudinaryResult.secure_url;
  const imagePublicId = cloudinaryResult.public_id;

  const createdUser = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(passwordHash),
      phone,
      profileImage: imageUrl,
      imagePublicId,
      role,
    },
    omit: {
      passwordHash: true,
    },
  });

  return createdUser;
};

/** Also logs out every other device; the returned tokens keep this one logged in */
const changePassword = async (
  userId: string,
  oldPass: string,
  newPass: string,
) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user?.passwordHash) {
    throw AppError.forbidden("No password is configured for this account.");
  }
  if (!(await verifyPassword(oldPass, user.passwordHash))) {
    throw AppError.forbidden(
      "The current password is incorrect. Please try again.",
    );
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(newPass),
      isFirstPasswordChanged: true,
      tokenVersion: { increment: 1 },
    },
    include: userInclude,
  });

  await disconnectUser(userId);

  return makeAuthTokens(updated);
};

const getUserData = async (userId: string) => {
  const userData = await prisma.user.findFirst({
    where: {
      id: userId,
    },

    include: {
      student: {
        select: {
          id: true,
          studentId: true,
          admissionSession: true,
          admissionDate: true,
          status: true,
          disciplineId: true,
          discipline: {
            select: {
              name: true,
            },
          },
        },
      },

      staffProfile: {
        include: {
          discipline: {
            select: {
              name: true,
              code: true,
              id: true,
            },
          },
        },
      },
      teacher: {
        include: {
          discipline: {
            select: {
              name: true,
            },
          },
        },
      },
    },
    omit: {
      passwordHash: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!userData) throw AppError.notFound("Student not found");

  return {
    ...userData,
    // The teacher portal shows the attendance report to discipline heads
    headOfDiscipline: userData.teacher
      ? await getHeadedDiscipline(userId)
      : null,
  };
};

const verifyUserEmail = async (payload: IVerifyEmail) => {
  const otp = payload.otp;
  const email = payload.email.trim().toLowerCase();

  const isUserExist = await prisma.user.findUnique({
    where: { email },
  });

  if (!isUserExist) {
    throw AppError.notFound("User not found with this email");
  }

  const otpKey = `user-verify-otp:${email}`;

  const redisOtp = await redisClient.get(otpKey);

  if (!redisOtp) {
    throw AppError.badRequest("Invalid OTP");
  }

  if (redisOtp.trim() !== otp.trim()) {
    throw AppError.badRequest("OTP does not match");
  }

  await redisClient.del(otpKey);

  const verifiedUser = await prisma.user.update({
    where: {
      email: isUserExist?.email,
    },
    data: {
      isEmailVerified: true,
    },
    omit: {
      passwordHash: true,
    },
  });

  const html = emailVerificationSuccessTemplate(
    isUserExist?.uid!,
    isUserExist?.name!,
  );

  await transpoter
    .sendMail({
      from: config.email_sender,
      to: isUserExist?.email,
      subject: "Email Verified Confirmation",
      html,
    })
    .catch((err) => {
      console.error("Failed to send confirmation email:", err);
    });

  return verifiedUser;
};

const sendVerificationOTP = async (email: string) => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: {
      email: normalizedEmail,
    },
  });

  const expiresIn = 5 * 60;
  const otpKey = `user-verify-otp:${user!.email}`;

  await redisClient.del(otpKey);

  const otpValue = crypto.randomInt(100000, 1000000).toString();

  await redisClient.set(otpKey, otpValue, {
    expiration: {
      type: "EX",
      value: expiresIn,
    },
  });

  const html = emailVerificationOtpTemplate(
    otpValue,
    user?.uid as string,
    user?.name as string,
  );
  await transpoter.sendMail({
    from: config.email_sender,
    to: email,
    subject: "Eamil Verification OTP",
    html,
  });

  return "OTP Send";
};

export const userServices = {
  createUser,
  changePassword,
  getUserData,
  verifyUserEmail,
  sendVerificationOTP,
};
