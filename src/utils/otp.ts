import crypto from "crypto";
import { redisClient } from "../lib/redis";
import AppError from "../errors/AppError";

const OTP_SECONDS = 5 * 60;
const MAX_ATTEMPTS = 5;

// Each code makes the next one wait twice as long: 1, 2, 4, 8, then 15 minutes
const FIRST_WAIT_SECONDS = 60;
const MAX_WAIT_SECONDS = 15 * 60;
// After an hour without a new code, the wait starts again at one minute
const SENDS_REMEMBERED_SECONDS = 60 * 60;

type OtpPurpose = "password-reset-otp" | "user-verify-otp";

const keysOf = (purpose: OtpPurpose, email: string) => {
  const otp = `${purpose}:${email}`;
  return {
    otp,
    attempts: `${otp}:attempts`,
    sends: `${otp}:sends`,
    wait: `${otp}:wait`,
  };
};

const expiresIn = (seconds: number) => ({
  expiration: { type: "EX" as const, value: seconds },
});

/**
 * Makes a new code and hands it to `send`. The code before it stops working.
 * Returns how many seconds the user has to wait for another one.
 */
const sendOtp = async (
  purpose: OtpPurpose,
  email: string,
  send: (otp: string) => Promise<unknown>,
) => {
  const keys = keysOf(purpose, email);

  const sends = Number(await redisClient.get(keys.sends)) || 0;
  const retryAfter = Math.min(
    FIRST_WAIT_SECONDS * 2 ** sends,
    MAX_WAIT_SECONDS,
  );

  // NX: of two requests at the same moment, only one sends an email
  const isAllowed = await redisClient.set(keys.wait, "1", {
    ...expiresIn(retryAfter),
    condition: "NX",
  });
  if (!isAllowed) {
    const seconds = Math.max(await redisClient.ttl(keys.wait), 1);
    const time =
      seconds > 90 ? `${Math.ceil(seconds / 60)} minutes` : `${seconds} seconds`;
    throw AppError.tooManyRequests(
      `Please wait ${time} before asking for another code`,
    );
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  await redisClient
    .multi()
    .set(keys.otp, otp, expiresIn(OTP_SECONDS))
    .del(keys.attempts)
    .set(keys.sends, String(sends + 1), expiresIn(SENDS_REMEMBERED_SECONDS))
    .exec();

  try {
    await send(otp);
  } catch (error) {
    // No email arrived, so the user may try again at once
    await redisClient.del([keys.otp, keys.wait]);
    throw error;
  }

  return { retryAfter };
};

/** Throws unless the code is right. A right code works only once. */
const useOtp = async (purpose: OtpPurpose, email: string, otp: string) => {
  const keys = keysOf(purpose, email);

  const saved = await redisClient.get(keys.otp);
  if (!saved) {
    throw AppError.badRequest("Invalid or expired OTP. Ask for a new code");
  }

  // Counted before comparing, so guesses sent at the same moment count too
  const attempts = await redisClient.incr(keys.attempts);
  if (attempts === 1) await redisClient.expire(keys.attempts, OTP_SECONDS);

  const isRight = attempts <= MAX_ATTEMPTS && saved === otp.trim();

  if (!isRight && attempts >= MAX_ATTEMPTS) {
    await redisClient.del(keys.otp);
    throw AppError.tooManyRequests("Too many wrong codes. Ask for a new code");
  }
  if (!isRight) {
    throw AppError.badRequest("OTP does not match");
  }

  // 0 when another request used the same code in the meantime
  if (!(await redisClient.del(keys.otp))) {
    throw AppError.badRequest("Invalid or expired OTP. Ask for a new code");
  }
  await redisClient.del([keys.attempts, keys.sends, keys.wait]);
};

export const otpUtils = { sendOtp, useOtp };
