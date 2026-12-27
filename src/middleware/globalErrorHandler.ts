import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { Prisma } from "../../generated/prisma/client";
import config from "../config";
import AppError from "../errors/AppError";

/** Errors of express itself, e.g. invalid JSON or a body that is too large */
const isClientError = (
  err: any,
): err is { statusCode: number; message: string } =>
  err?.expose === true && err.statusCode >= 400 && err.statusCode < 500;

export const globalErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  let statusCode: number = httpStatus.INTERNAL_SERVER_ERROR;
  let message: string = "Something went wrong!";

  if (err instanceof AppError || isClientError(err)) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err instanceof ZodError) {
    statusCode = httpStatus.BAD_REQUEST;
    message = err.issues[0]?.message ?? "Validation failed";
  } else if (err instanceof MulterError) {
    statusCode = httpStatus.BAD_REQUEST;
    message = err.message;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") {
      statusCode = httpStatus.NOT_FOUND;
      message = "Resource not found";
    } else if (err.code === "P2002") {
      statusCode = httpStatus.CONFLICT;
      message = "This record already exists";
    } else if (err.code === "P2003") {
      statusCode = httpStatus.CONFLICT;
      message = "This record is linked to other data";
    }
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    statusCode = httpStatus.BAD_REQUEST;
    message = "Incorrect fields or missing fields";
  }

  // Details of an unexpected error are for the server log, not for the client
  if (statusCode >= 500) {
    console.error(`${req.method} ${req.originalUrl}`, err);
  }

  const isDevelopment = config.node_env === "development";

  res.status(statusCode).json({
    success: false,
    message,
    ...(isDevelopment && {
      error: err?.message,
      stack: err?.stack,
    }),
  });
};
