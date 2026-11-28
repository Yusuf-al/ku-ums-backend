import {
  AccessList,
  UserRole,
  UserStatus,
} from "../../../generated/prisma/client";

export interface IUser {
  name: string;
  email: string;
  passwordHash?: string | null;
  phone: string;
  profileImage?: Buffer;
  role: UserRole;
  status?: UserStatus;
  accessList?: AccessList[];
}

export interface IVerifyEmail {
  otp: string;
  email: string;
}
