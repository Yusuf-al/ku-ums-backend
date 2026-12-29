import { UserRole } from "../../generated/prisma/client";
import { IAuthenticatedBus } from "../modules/bus/bus.interface";
import {
  IStaffJwtpayload,
  ISuperAdminJwtpayload,
  ITeacherJwtpayload,
} from "../modules/auth/auth.interface";

declare global {
  namespace Express {
    interface Request {
      /** Bus staff, set by busAuth(). Not a user */
      bus?: IAuthenticatedBus;
      user?:
        | IStudentJwtpayload
        | IStaffJwtpayload
        | ITeacherJwtpayload
        | ISuperAdminJwtpayload
        | (IJwtpayload & { email: string });
    }
  }
}
