import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { AnnouncementStatus } from "../../../generated/prisma/client";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { sendStoredFile } from "../courseChat/courseChat.upload";
import { IAnnouncementQuery } from "./announcement.interface";
import { announcementServices } from "./announcement.service";
import { resourceTypeOf } from "./announcement.upload";
import { announcementValidators } from "./announcement.validation";

/** Use it after auth(), before a file is read from the request */
const assertCanPost = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    await announcementServices.assertCanPost(req.user.id);
    next();
  },
);

const savedMessage = (status: AnnouncementStatus) =>
  status === AnnouncementStatus.PUBLISHED
    ? "Announcement published"
    : "Announcement sent for approval";

const createAnnouncementIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.createAnnouncement(
      req.user.id,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: savedMessage(result.status),
      data: result,
    });
  },
);

const resubmitAnnouncementIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.resubmitAnnouncement(
      req.user.id,
      req.params.id as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: savedMessage(result.status),
      data: result,
    });
  },
);

const uploadAttachmentIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.uploadAttachment(
      req.user.id,
      req.file,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "File uploaded successfully",
      data: result,
    });
  },
);

const getOptionsFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.getOptions(req.user.id);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Announcement options retrieved successfully",
      data: result,
    });
  },
);

const getApprovalRouteFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.getApprovalRoute(
      req.user.id,
      announcementValidators.targetValidationSchema.parse(req.query),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Approval route retrieved successfully",
      data: result,
    });
  },
);

const getFeedFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.getFeed(
      req.user.id,
      req.query as IAnnouncementQuery,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Announcements retrieved successfully",
      data: result,
    });
  },
);

const getMyAnnouncementsFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.getMyAnnouncements(
      req.user.id,
      req.query as IAnnouncementQuery,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Your announcements retrieved successfully",
      data: result,
    });
  },
);

const getApprovalsFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.getApprovals(
      req.user.id,
      req.query as IAnnouncementQuery,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Announcement approvals retrieved successfully",
      data: result,
    });
  },
);

const getAnnouncementFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.getAnnouncement(
      req.user.id,
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Announcement retrieved successfully",
      data: result,
    });
  },
);

const approveAnnouncementIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.approveAnnouncement(
      req.user.id,
      req.params.id as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message:
        result.status === AnnouncementStatus.PUBLISHED
          ? "Announcement approved and published"
          : "Announcement approved and sent to the next approver",
      data: result,
    });
  },
);

const rejectAnnouncementIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.rejectAnnouncement(
      req.user.id,
      req.params.id as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Announcement rejected",
      data: result,
    });
  },
);

const withdrawAnnouncementIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.withdrawAnnouncement(
      req.user.id,
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Announcement withdrawn",
      data: result,
    });
  },
);

const deleteAnnouncementFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await announcementServices.deleteAnnouncement(
      req.user.id,
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Announcement deleted",
      data: result,
    });
  },
);

const downloadAttachment = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const file = await announcementServices.getAttachment(
      req.user.id,
      req.params.attachmentId as string,
    );

    await sendStoredFile(res, next, {
      publicId: file.filePublicId,
      resourceType: resourceTypeOf(file.kind),
      name: file.fileName,
      mimeType: file.fileMimeType,
    });
  },
);

export const announcementController = {
  assertCanPost,
  createAnnouncementIntoDB,
  resubmitAnnouncementIntoDB,
  uploadAttachmentIntoDB,
  getOptionsFromDB,
  getApprovalRouteFromDB,
  getFeedFromDB,
  getMyAnnouncementsFromDB,
  getApprovalsFromDB,
  getAnnouncementFromDB,
  approveAnnouncementIntoDB,
  rejectAnnouncementIntoDB,
  withdrawAnnouncementIntoDB,
  deleteAnnouncementFromDB,
  downloadAttachment,
};
