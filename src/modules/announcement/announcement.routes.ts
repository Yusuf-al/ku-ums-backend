import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { announcementController } from "./announcement.controller";
import { parseAnnouncementFile } from "./announcement.upload";
import { announcementValidators } from "./announcement.validation";

const announcementRoutes = Router();

// TEACHER: only discipline heads and school deans, checked in the service
const AUTHORS = [UserRole.STAFF, UserRole.TEACHER, UserRole.SUPER_ADMIN];
const APPROVERS = [UserRole.TEACHER, UserRole.SUPER_ADMIN];

// Every role: published announcements for the user
announcementRoutes.get("/feed", auth(), announcementController.getFeedFromDB);

// ---------- Authors ----------

// Every role: tells the page whether to offer the composer and the approvals
announcementRoutes.get(
  "/options",
  auth(),
  announcementController.getOptionsFromDB,
);

announcementRoutes.get(
  "/approval-route",
  auth(AUTHORS),
  announcementController.getApprovalRouteFromDB,
);

announcementRoutes.get(
  "/my",
  auth(AUTHORS),
  announcementController.getMyAnnouncementsFromDB,
);

announcementRoutes.post(
  "/",
  auth(AUTHORS),
  validateRequest(announcementValidators.saveAnnouncementValidationSchema),
  announcementController.createAnnouncementIntoDB,
);

announcementRoutes.post(
  "/attachments",
  auth(AUTHORS),
  announcementController.assertCanPost,
  parseAnnouncementFile,
  announcementController.uploadAttachmentIntoDB,
);

// ---------- Approvers ----------

announcementRoutes.get(
  "/approvals",
  auth(APPROVERS),
  announcementController.getApprovalsFromDB,
);

announcementRoutes.patch(
  "/:id/approve",
  auth(APPROVERS),
  validateRequest(announcementValidators.decideValidationSchema),
  announcementController.approveAnnouncementIntoDB,
);

announcementRoutes.patch(
  "/:id/reject",
  auth(APPROVERS),
  validateRequest(announcementValidators.decideValidationSchema),
  announcementController.rejectAnnouncementIntoDB,
);

// ---------- One announcement ----------

announcementRoutes.get(
  "/attachments/:attachmentId/download",
  auth(),
  announcementController.downloadAttachment,
);

// The author edits a rejected announcement and submits it again
announcementRoutes.patch(
  "/:id",
  auth(AUTHORS),
  validateRequest(announcementValidators.saveAnnouncementValidationSchema),
  announcementController.resubmitAnnouncementIntoDB,
);

announcementRoutes.patch(
  "/:id/withdraw",
  auth(AUTHORS),
  announcementController.withdrawAnnouncementIntoDB,
);

// Which ones a head or a dean may delete is checked in the service
announcementRoutes.delete(
  "/:id",
  auth(APPROVERS),
  announcementController.deleteAnnouncementFromDB,
);

// Keep it below the other GET routes
announcementRoutes.get(
  "/:id",
  auth(),
  announcementController.getAnnouncementFromDB,
);

export default announcementRoutes;
