import { ProfileChangeRequestStatus } from "../../../generated/prisma/client";
import { ProfileField } from "./profile.constant";

/** Dates are "YYYY-MM-DD"; null only for optional fields */
export type ProfileValues = Partial<Record<ProfileField, string | null>>;

export interface IProfileChange {
  field: ProfileField;
  from: string | null;
  to: string | null;
}

export interface ICreateChangeRequest {
  reason: string;
  changes: ProfileValues;
}

export interface IApplyChangeRequest {
  requestId: string;
  changes: ProfileValues;
}

export interface IChangeRequestQuery {
  status?: string; // a status, or OPEN = pending and approved
  page?: number;
  limit?: number;
}

export interface IStaffQuery {
  searchTerm?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export interface IChangeRequestDTO {
  id: string;
  status: ProfileChangeRequestStatus;
  reason: string;
  changes: IProfileChange[];
  appliedChanges: IProfileChange[] | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  reviewRemarks: string | null;
  completedBy: string | null;
  completedAt: Date | null;
  createdAt: Date;
}
