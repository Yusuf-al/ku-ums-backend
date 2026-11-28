import { AccessList, UserRole } from "../../generated/prisma/client";

export interface SocketUser {
  id: string;
  role: UserRole;
  accessList: AccessList[];
}

export interface SocketData {
  user: SocketUser;
}
