import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";

import { sendResponse } from "../../utils/sendResponse";
import httpStatus from "http-status";
import {
  ChatMessagePolicy,
  CourseStatus,
} from "../../../generated/prisma/client";
import { chatServices } from "./courseChat.service";
import { uploadChatFile } from "./courseChat.upload";
import {
  assignModeratorSchema,
  chatFilesQuerySchema,
  createMessageSchema,
  markMessagesReadSchema,
  muteGroupSchema,
  messagePaginationSchema,
  updateGroupPolicySchema,
  updateMemberPermissionSchema,
  updateMessageSchema,
} from "./courseChat.validation";
import {
  getUnreadCounts,
  markGroupRead,
  muteGroup,
  notifyUnread,
} from "./courseChat.unread";
import { pushChatMessage } from "../notification/notification.push";
import { emitToRooms, emitToUsers } from "../../socket/socket.emitter";

const createChatGroupIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await chatServices.createCourseChatGroup(
      req.body.offeredCourseId as string,
      req.user.tid as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Chat group created successfully",
      data: result,
    });
  },
);

const assignStudentModerator = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { groupId } = req.params;
    const { memberId } = assignModeratorSchema.parse(req.body);
    const result = await chatServices.assignModerator(
      groupId as string,
      req.user.id,
      memberId,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "New Modaretor added successfully",
      data: result,
    });
  },
);

const getMessages = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { groupId } = req.params;
    const query = messagePaginationSchema.parse(req.query);
    const result = await chatServices.getMessages(
      groupId as string,
      req.user.id,
      query.limit,
      query.cursor,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "New Modaretor added successfully",
      data: result,
    });
  },
);

const getFiles = catchAsync(async (req: Request, res: Response) => {
  const result = await chatServices.getFiles(
    req.params.groupId as string,
    req.user.id,
    chatFilesQuerySchema.parse(req.query),
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Files retrieved successfully",
    data: result,
  });
});

// Step 1 of sending a file: upload to Cloudinary, return metadata (nothing is saved to the DB yet).
const uploadAttachment = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { groupId } = req.params;
    const result = await uploadChatFile(groupId as string, req.file);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "File uploaded successfully",
      data: result,
    });
  },
);

const createMessage = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { groupId } = req.params;
    const payload = createMessageSchema.parse(req.body);

    const result = await chatServices.createMessage(
      groupId as string,
      req.user.id,
      payload,
    );

    // Sent over REST: the open rooms must hear about it too
    await Promise.all([
      emitToRooms([`chat:${groupId}`], "message:new", result),
      notifyUnread(groupId as string, req.user.id),
      pushChatMessage(groupId as string, result),
    ]);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Message sent successfully",
      data: result,
    });
  },
);

const editMessage = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { messageId } = req.params;
    const payload = updateMessageSchema.parse(req.body);

    const result = await chatServices.editMessage(
      messageId as string,
      req.user.id,
      payload,
    );

    await emitToRooms([`chat:${result.chatGroupId}`], "message:updated", result);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Message updated successfully",
      data: result,
    });
  },
);

const updateGroupPolicy = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { groupId } = req.params;
    const payload = updateGroupPolicySchema.parse(req.body);

    const result = await chatServices.updateGroupPolicy(
      groupId as string,
      req.user.id,
      payload.messagePolicy as ChatMessagePolicy,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Group policy updated successfully",
      data: result,
    });
  },
);

const updateMemberPermission = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { groupId, memberId } = req.params;
    const payload = updateMemberPermissionSchema.parse(req.body);

    const result = await chatServices.updateMemberPermission(
      groupId as string,
      req.user.id,
      memberId as string,
      payload.canSendMessage,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Group policy updated successfully",
      data: result,
    });
  },
);
const markMessagesRead = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { groupId } = req.params;
    const payload = markMessagesReadSchema.parse(req.body);

    const result = await chatServices.markMessagesRead(
      groupId as string,
      req.user.id,
      payload.messageIds,
    );

    if (result.length) {
      await Promise.all([
        emitToRooms([`chat:${groupId}`], "message:read:updated", {
          userId: req.user.id,
          receipts: result,
        }),
        emitToUsers([req.user.id], "chat:unread", { groupId }),
      ]);
    }

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Read receipts updated successfully",
      data: result,
    });
  },
);

const getGroupByCourse = catchAsync(async (req: Request, res: Response) => {
  const result = await chatServices.getGroupByCourse(
    req.params.courseId as string,
    req.user.id,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Chat group retrieved successfully",
    data: result,
  });
});

const getMembers = catchAsync(async (req: Request, res: Response) => {
  const result = await chatServices.getMembers(
    req.params.groupId as string,
    req.user.id,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Members retrieved successfully",
    data: result,
  });
});

const getUnreadMessageCounts = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await getUnreadCounts(req.user.id);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Unread counts retrieved successfully",
      data: result,
    });
  },
);

const muteRoom = catchAsync(async (req: Request, res: Response) => {
  const { duration } = muteGroupSchema.parse(req.body);
  const result = await muteGroup(
    req.params.groupId as string,
    req.user.id,
    duration,
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: duration ? "Chat muted" : "Chat is not muted any more",
    data: result,
  });
});

const markRoomRead = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const { groupId } = req.params;
    const result = await markGroupRead(groupId as string, req.user.id);

    if (result.length) {
      await Promise.all([
        emitToRooms([`chat:${groupId}`], "message:read:updated", {
          userId: req.user.id,
          receipts: result,
        }),
        emitToUsers([req.user.id], "chat:unread", { groupId }),
      ]);
    }

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Room marked as read",
      data: result,
    });
  },
);

// const deleteMessage = catchAsync(
//   async (req: Request, res: Response, next: NextFunction) => {
//     const { messageId } = req.params;
//     const result = await chatServices.deleteMessage(
//       messageId as string,
//       req.user.id,
//     );

//     // Update open rooms when the request came over REST
//     getIO()?.to(`chat:${result.chatGroupId}`).emit("message:deleted", result);

//     sendResponse(res, {
//       success: true,
//       statusCode: httpStatus.OK,
//       message: "Message deleted successfully",
//       data: result,
//     });
//   },
// );

export const chatController = {
  createChatGroupIntoDB,
  assignStudentModerator,
  getMessages,
  getFiles,
  createMessage,
  uploadAttachment,
  markMessagesRead,
  editMessage,
  updateGroupPolicy,
  updateMemberPermission,
  getGroupByCourse,
  getMembers,
  getUnreadMessageCounts,
  muteRoom,
  markRoomRead,
};
