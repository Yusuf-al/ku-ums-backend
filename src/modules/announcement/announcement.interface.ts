import {
  AnnouncementAttachmentKind,
  AnnouncementAuthority,
  AnnouncementDecision,
  AnnouncementScope,
  AnnouncementStatus,
} from "../../../generated/prisma/client";

/** A discipline together with the school it is in */
export interface IDisciplinePlace {
  disciplineId: string;
  schoolId: string;
}

/** Everything about the logged-in user that these rules depend on */
export interface IAnnouncementActor {
  id: string;
  isSuperAdmin: boolean;
  /** Students only */
  admissionSession: string | null;
  /** Where the user belongs, as a member or by holding the post */
  disciplineIds: string[];
  schoolIds: string[];
  staffOf: IDisciplinePlace | null;
  headOf: IDisciplinePlace | null;
  /** School id */
  deanOf: string | null;
}

export interface IAnnouncementTarget {
  scope: AnnouncementScope;
  admissionSession: string | null;
  disciplineId: string | null;
  schoolId: string | null;
}

export interface IApprovalStep {
  level: AnnouncementAuthority;
  disciplineId: string | null;
  schoolId: string | null;
}

export interface ISubmission {
  postedAs: AnnouncementAuthority;
  /** Empty = published at once */
  steps: IApprovalStep[];
}

export interface ITargetPayload {
  scope: AnnouncementScope;
  admissionSession?: string;
  disciplineId?: string;
  schoolId?: string;
}

export interface ISaveAnnouncement extends ITargetPayload {
  title: string;
  content: string;
  /** Uploaded documents; images are found through the content */
  attachmentIds: string[];
}

export interface IDecideAnnouncement {
  /** The revision the approver has read */
  revision: number;
  remarks?: string;
}

export interface IAnnouncementQuery {
  scope?: string;
  searchTerm?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export interface IPlaceDTO {
  id: string;
  name: string;
}

export interface IAnnouncementListItem {
  id: string;
  title: string;
  excerpt: string;
  scope: AnnouncementScope;
  admissionSession: string | null;
  discipline: IPlaceDTO | null;
  school: IPlaceDTO | null;
  status: AnnouncementStatus;
  author: {
    name: string;
    profileImage: string;
    postedAs: AnnouncementAuthority;
  };
  attachmentCount: number;
  publishedAt: Date | null;
  createdAt: Date;
}

export interface IApprovalStepDTO {
  level: AnnouncementAuthority;
  /** The discipline or school of the post, null for the super admin */
  place: string | null;
  /** Who holds the post, null = vacant or the super admin */
  approver: string | null;
  /** Who decides because the post is vacant */
  standIn: AnnouncementAuthority | null;
}

export interface IApprovalDecisionDTO extends IApprovalStepDTO {
  id: string;
  decision: AnnouncementDecision;
  decidedBy: string | null;
  decidedAt: Date | null;
  remarks: string | null;
}

export interface IAttachmentDTO {
  id: string;
  kind: AnnouncementAttachmentKind;
  fileName: string;
  fileMimeType: string;
  fileSize: number;
}

export interface IAnnouncementDetails extends IAnnouncementListItem {
  content: string;
  revision: number;
  attachments: IAttachmentDTO[];
  /** null for recipients: the approval is an internal matter */
  approvals: IApprovalDecisionDTO[] | null;
  can: {
    decide: boolean;
    edit: boolean;
    withdraw: boolean;
    delete: boolean;
  };
}
