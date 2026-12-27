import { NextFunction, Request, Response } from "express";
import AppError from "../errors/AppError";
import { catchAsync } from "../utils/catchAsync";
import {
  canViewProfile,
  findProfileScope,
  ProfileKind,
} from "../utils/profileAccess";

/** Discipline and ownership check for one profile. Use it after auth(). */
export const requireProfileAccess = (kind: ProfileKind, param = "id") =>
  catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const target = await findProfileScope(kind, req.params[param] as string);

    if (!target) throw AppError.notFound("Profile not found");
    if (!canViewProfile(req.user, kind, target)) {
      throw AppError.forbidden(
        kind === "staff"
          ? "You can only open your own staff profile"
          : "You can only open profiles of your own discipline",
      );
    }

    next();
  });
