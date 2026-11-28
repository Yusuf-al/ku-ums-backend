import { UserStatus } from "../../generated/prisma/client";
import AppError from "../errors/AppError";
import { prisma } from "../lib/prisma";

export const checkUser = async (userId: string, uid: string) => {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
      uid,
    },
  });

  if (!user) {
    throw AppError.notFound("User account not found");
  }

  // Check account status
  if (user.status !== UserStatus.ACTIVE) {
    throw AppError.forbidden(
      "Your account is inactive or blocked. Please contact the administrator.",
    );
  }

  // Check email verification
  if (!user.isEmailVerified) {
    throw AppError.forbidden("Please verify your email address to continue.");
  }

  // Check phone verification
  if (!user.isPhoneVerified) {
    throw AppError.forbidden("Please verify your phone number to continue.");
  }

  // Check initial password change
  if (!user.isFirstPasswordChanged) {
    throw AppError.forbidden(
      "Please change your temporary password before continuing.",
    );
  }

  return user;
};
