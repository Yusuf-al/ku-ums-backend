import { NextFunction, Request, Response } from "express";
import config from "../config";
import { sendResponse } from "./sendResponse";

/** The live website. Other addresses are added with CLIENT_URL, separated by commas */
const WEBSITE = "https://ku-ums-frontend.netlify.app";

const toOrigin = (url: string) => {
  try {
    return new URL(url.trim()).origin;
  } catch {
    return null;
  }
};

const allowedOrigins = new Set(
  [
    WEBSITE,
    ...(process.env.CLIENT_URL?.split(",") ?? []),
    config.app_url ?? "",
    config.payment.web_url ?? "",
  ]
    .map(toOrigin)
    .filter((origin) => origin !== null && origin !== "null"),
);

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * No origin: not a browser page (the mobile app, the payment gateway's server).
 * The same host: the mobile app's socket names this server as its origin.
 */
export const isAllowedOrigin = (origin?: string, host?: string) => {
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  if (config.node_env === "development" && LOCAL_ORIGIN.test(origin)) {
    return true;
  }

  return !!host && toOrigin(origin) !== null && new URL(origin).host === host;
};

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

/** The payment gateway sends the student's browser here from its own page */
const PAYMENT_GATEWAY_PATHS = /^\/api\/v1\/payment\/(callback\/[^/]+|ipn)\/?$/;

/**
 * CORS only stops another website from reading the answer. A plain form on it
 * could still change data with the cookies of a logged-in user, so that is refused here.
 */
export const rejectForeignOrigin = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (
    SAFE_METHODS.includes(req.method) ||
    PAYMENT_GATEWAY_PATHS.test(req.path) ||
    isAllowedOrigin(req.headers.origin, req.headers.host)
  ) {
    return next();
  }

  sendResponse(res, {
    statusCode: 403,
    success: false,
    message: "This website is not allowed to use this service",
  });
};
