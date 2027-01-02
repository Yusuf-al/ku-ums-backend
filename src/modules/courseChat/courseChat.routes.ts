import { Router } from "express";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { UserRole } from "../../../generated/prisma/client";
import { chatController } from "./courseChat.controller";
import { createChatGroupSchema } from "./courseChat.validation";
import {
  assertCanUpload,
  downloadChatFile,
  parseChatFile,
} from "./courseChat.upload";

const chatRoutes = Router();

const chatAccess = auth([UserRole.TEACHER, UserRole.STUDENT]);

// ============================================
// Chat Group Routes
// ============================================

// Create chat group (only a teacher assigned to the offered course)
chatRoutes.post(
  "/create-chat-group",
  auth([UserRole.TEACHER]),
  validateRequest(createChatGroupSchema),
  chatController.createChatGroupIntoDB,
);

// Unread counts for every group of the signed-in user
chatRoutes.get(
  "/unread-counts",
  chatAccess,
  chatController.getUnreadMessageCounts,
);

chatRoutes.post(
  "/groups/:groupId/read-all",
  chatAccess,
  chatController.markRoomRead,
);

// Only the phone alerts of the signed-in user
chatRoutes.patch("/groups/:groupId/mute", chatAccess, chatController.muteRoom);

// Get group by course
chatRoutes.get(
  "/groups/by-course/:courseId",
  chatAccess,
  chatController.getGroupByCourse,
);

// Get group members
chatRoutes.get(
  "/groups/:groupId/members",
  chatAccess,
  chatController.getMembers,
);

// Assign student moderator
chatRoutes.patch(
  "/groups/:groupId/moderator",
  chatAccess,
  chatController.assignStudentModerator,
);

// Update group policy
chatRoutes.patch(
  "/groups/:groupId/policy",
  chatAccess,
  chatController.updateGroupPolicy,
);

// Update member permission
chatRoutes.patch(
  "/groups/:groupId/members/permission/:memberId",
  chatAccess,
  chatController.updateMemberPermission,
);

// ============================================
// Chat Message Routes
// ============================================

// Get messages
chatRoutes.get(
  "/groups/:groupId/messages",
  chatAccess,
  chatController.getMessages,
);

// Shared photos, videos and documents, newest first
chatRoutes.get("/groups/:groupId/files", chatAccess, chatController.getFiles);

// Upload one attachment (multipart, field "file"). Order matters:
// auth -> membership/send permission -> multer (so non-members never get to stream data).
chatRoutes.post(
  "/groups/:groupId/attachments",
  chatAccess,
  assertCanUpload,
  parseChatFile,
  chatController.uploadAttachment,
);

// Download an attachment (streamed through the backend, members only)
chatRoutes.get("/messages/:messageId/download", chatAccess, downloadChatFile);

// Create message
chatRoutes.post(
  "/groups/:groupId/messages",
  chatAccess,
  chatController.createMessage,
);

// Mark messages as read
chatRoutes.post(
  "/groups/:groupId/messages/read",
  chatAccess,
  chatController.markMessagesRead,
);

// Edit message
chatRoutes.patch(
  "/messages/:messageId",
  chatAccess,
  chatController.editMessage,
);

// Delete message (when implemented)
// chatRoutes.delete(
//   "/messages/:messageId",
//   chatAccess,
//   chatController.deleteMessage,
// );

export default chatRoutes;
