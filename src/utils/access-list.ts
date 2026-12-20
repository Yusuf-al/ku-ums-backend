import { AccessList, UserRole } from "../../generated/prisma/client";

export const ROLE_ACCESS_LIST: Record<UserRole, AccessList[]> = {
  STUDENT: [],

  TEACHER: [AccessList.CREATE_CA],

  STAFF: [
    AccessList.CREATE_STUDENT,
    AccessList.CREATE_TEACHER,
    AccessList.CREATE_NOTICE,
  ],
  SUPER_ADMIN: [],
};
