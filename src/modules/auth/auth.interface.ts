import { AccessList, UserRole } from "../../../generated/prisma/client";

export interface IJwtpayload {
  id: string;
  name: string;
  email: string;
  discipline?: string;
  disciplineId?: string;
  school?: string;
  role: UserRole;
  accessList?: AccessList[];
}

export interface IStaffJwtpayload {
  id: string;
  staffId: string;
  uid: string;
  name: string;
  email: string;
  discipline?: string;
  disciplineId?: string;
  school?: string;
  role: UserRole;
  accessList?: AccessList[];
}

export interface ITeacherJwtpayload {
  id: string;
  tid: string;
  uid: string;
  name: string;
  email: string;
  discipline?: string;
  disciplineId?: string;
  school?: string;
  deanOfSchoolId?: string;
  headOfDisciplineId?: string;
  role: UserRole;
  accessList?: AccessList[];
}

export interface IStudentJwtpayload {
  id: string;
  sid: string;
  uid: string;
  name: string;
  discipline?: string;
  disciplineId?: string;
  admissionSession?: string;
  role: UserRole;
  accessList?: AccessList[];
}

export interface ISuperAdminJwtpayload {
  id: string;
  uid: string;
  name: string;
  role: UserRole;
  accessList?: AccessList[];
}

export interface Ilogin {
  uid?: string;
  email?: string;
  password: string;
}

export interface IResetPassword {
  email: string;
  uid: string;
  otp: string;
  password: string;
}
