import {
  AccessList,
  UserRole,
  UserStatus,
} from "../../../generated/prisma/client";

export interface IStaff {
  schoolId: string;
  disciplineId: string;
  jobTitle: string;
  userId: string;
  joiningDate: string;
  fatherName: string;
  motherName: string;
  district: string;
  upazilla: string;
  address?: string;
  dateOfBirth: string | Date;
}
