import { UserRole } from "../../generated/prisma/client";
import {
  IStaffJwtpayload,
  ISuperAdminJwtpayload,
  ITeacherJwtpayload,
} from "../modules/auth/auth.interface";

declare global {
  namespace Express {
    interface Request {
      user?:
        | IStudentJwtpayload
        | IStaffJwtpayload
        | ITeacherJwtpayload
        | ISuperAdminJwtpayload
        | (IJwtpayload & { email: string });
    }
  }
}
