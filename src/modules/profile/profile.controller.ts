import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { UserRole } from "../../../generated/prisma/client";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { IChangeRequestQuery, IStaffQuery } from "./profile.interface";
import { profileService } from "./profile.service";
import { profileChangeRequestService } from "./profileChangeRequest.service";

const findMyProfile = (req: Request) => {
  switch (req.user.role as UserRole) {
    case UserRole.STUDENT:
      return profileService.getStudentProfile(req.user, req.user.sid);
    case UserRole.TEACHER:
      return profileService.getTeacherProfile(req.user, req.user.tid);
    case UserRole.STAFF:
      return profileService.getStaffProfile(req.user.staffId);
    default:
      return profileService.getAdminProfile(req.user.id);
  }
};

const myProfile = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await findMyProfile(req);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Profile retrieved successfully",
      data: result,
    });
  },
);

const studentProfile = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileService.getStudentProfile(
      req.user,
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student profile retrieved successfully",
      data: result,
    });
  },
);

const teacherProfile = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileService.getTeacherProfile(
      req.user,
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Teacher profile retrieved successfully",
      data: result,
    });
  },
);

const staffProfile = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileService.getStaffProfile(
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Staff profile retrieved successfully",
      data: result,
    });
  },
);

const allStaff = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileService.getAllStaff(req.query as IStaffQuery);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "All staff",
      data: result,
    });
  },
);

const updateStaff = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileService.updateStaff(
      req.params.id as string,
      req.body.changes,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Staff profile updated successfully",
      data: result,
    });
  },
);

const applyToStudent = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileChangeRequestService.applyRequest(
      req.user,
      "student",
      req.params.id as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Student profile updated successfully",
      data: result,
    });
  },
);

const applyToTeacher = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileChangeRequestService.applyRequest(
      req.user,
      "teacher",
      req.params.id as string,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Teacher profile updated successfully",
      data: result,
    });
  },
);

const createRequest = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileChangeRequestService.createRequest(
      req.user.id,
      req.body,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Change request sent to your discipline staff",
      data: result,
    });
  },
);

const myRequests = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileChangeRequestService.getMyRequests(req.user.id);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Change requests retrieved successfully",
      data: result,
    });
  },
);

const cancelRequest = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileChangeRequestService.cancelRequest(
      req.user.id,
      req.params.requestId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Change request cancelled",
      data: result,
    });
  },
);

const disciplineRequests = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileChangeRequestService.getDisciplineRequests(
      req.user,
      req.query as IChangeRequestQuery,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Change requests retrieved successfully",
      data: result,
    });
  },
);

const approveRequest = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileChangeRequestService.approveRequest(
      req.user,
      req.params.requestId as string,
      req.body.remarks,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Change request approved",
      data: result,
    });
  },
);

const rejectRequest = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await profileChangeRequestService.rejectRequest(
      req.user,
      req.params.requestId as string,
      req.body.remarks,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Change request rejected",
      data: result,
    });
  },
);

export const profileController = {
  myProfile,
  studentProfile,
  teacherProfile,
  staffProfile,
  allStaff,
  updateStaff,
  applyToStudent,
  applyToTeacher,
  createRequest,
  myRequests,
  cancelRequest,
  disciplineRequests,
  approveRequest,
  rejectRequest,
};
