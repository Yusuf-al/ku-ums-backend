import { Router } from "express";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";
import { chatController } from "./courseChat.controller";

const chatRoutes = Router();

const chatAccess = auth([UserRole.TEACHER, UserRole.STUDENT]);

// ============================================
// Chat Group Routes
// ============================================

// Create chat group
chatRoutes.post("/create-chat-group", chatController.createChatGroupIntoDB);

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
