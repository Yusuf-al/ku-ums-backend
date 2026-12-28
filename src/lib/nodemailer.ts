import nodemailer from "nodemailer";
import config from "../config";

export const transpoter = nodemailer.createTransport({
  service: "Gmail",
  auth: {
    user: config.smtp_user,
    pass: config.smtp_password,
  },
  // The default is minutes, and requests wait for the email
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
});
