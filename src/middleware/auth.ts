import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../utils/catchAsync";
import { getPayload, isTokenCurrent, jwtUtils, userInclude } from "../utils/jwt";
import config from "../config";

import { prisma } from "../lib/prisma";
import { UserRole, UserStatus } from "../../generated/prisma/client";
import AppError from "../errors/AppError";
import { JwtPayload } from "jsonwebtoken";

export const auth = (roles: UserRole[] = []) => {
  return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    // 1. Get the token (cookie or "Bearer xxx" header)
    const header = req.headers.authorization;
    const accessToken =
      req.cookies?.accessToken ||
      (header?.startsWith("Bearer ") ? header.split(" ")[1] : undefined);

    if (!accessToken) {
      throw AppError.unauthorized(
        "You are not logged in. Please login to access",
      );
    }

    // 2. Verify it
    const result = jwtUtils.verifyToken(accessToken, config.jwt_access_secret);

    if (!result.success || !result.token) {
      throw AppError.unauthorized("Invalid or expired token");
    }

    const { id } = result.token as JwtPayload;

    if (!id) {
      throw AppError.unauthorized("Invalid token");
    }

    // 3. Load the user fresh from the DB
    const user = await prisma.user.findUnique({
      where: { id },
      include: userInclude,
    });

    if (!user) {
      throw AppError.unauthorized("User not found");
    }

    // Logged out from another device, or the password was changed
    if (!isTokenCurrent(result.token, user)) {
      throw AppError.unauthorized("You were logged out. Please login again");
    }

    // 4. Check status
    if (user.status === UserStatus.SUSPENDED) {
      throw AppError.forbidden(
        "Your account has been SUSPENDED. Contact support.",
      );
    }

    // 5. Check role (using the DB role, not the token role)
    if (roles.length && !roles.includes(user.role)) {
      throw AppError.forbidden("Access forbidden");
    }

    // 6. Set req.user (same shape as the login token)
    const payload = getPayload(user);

    req.user =
      user.role === UserRole.STAFF
        ? { ...payload, email: user.email }
        : payload;

    next();
  });
};
