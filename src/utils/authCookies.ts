import { CookieOptions, Response } from "express";
import config from "../config";

/**
 * One definition for login, refresh and logout: a browser only removes a cookie
 * when it is cleared with the same attributes it was set with.
 */
export const authCookieOptions = (): CookieOptions => {
  const isDevelopment = config.node_env === "development";

  return {
    httpOnly: true,
    secure: !isDevelopment,
    sameSite: isDevelopment ? "lax" : "none",
    path: "/",
  };
};

const DAY = 1000 * 60 * 60 * 24;
export const ACCESS_COOKIE_AGE = DAY;
export const REFRESH_COOKIE_AGE = 7 * DAY;

export const setAuthCookies = (
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
) => {
  res.cookie("accessToken", tokens.accessToken, {
    ...authCookieOptions(),
    maxAge: ACCESS_COOKIE_AGE,
  });

  res.cookie("refreshToken", tokens.refreshToken, {
    ...authCookieOptions(),
    maxAge: REFRESH_COOKIE_AGE,
  });
};
