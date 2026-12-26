import bcrypt from "bcryptjs";
import config from "../config";

export const hashPassword = (password: string) =>
  bcrypt.hash(password, Number(config.bcrypt_salt_round));

/** Accounts created before passwords were hashed still hold the plain password */
export const verifyPassword = (password: string, stored: string) =>
  stored.startsWith("$2")
    ? bcrypt.compare(password, stored)
    : Promise.resolve(password === stored);
