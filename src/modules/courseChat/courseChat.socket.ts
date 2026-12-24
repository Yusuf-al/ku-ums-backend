import { Socket, Server } from "socket.io";
import { chatServices } from "./courseChat.service";
import { createMessageSchema } from "./courseChat.validation";
import { markGroupRead, notifyUnread } from "./courseChat.unread";
import {
  JoinGroupPayload,
  ReadMessagePayload,
  SendMessagePayload,
  SocketUser,
  TypingPayload,
} from "./courseChat.interface";

const emitError = (socket: Socket, event: string, message: string) => {
  socket.emit("chat:error", {
    event,
    message,
  });
};

export const registerCourseChatEvents = (io: Server, socket: Socket) => {
  const user = socket.data.user as SocketUser;

  // Join an authorized course chat room.
  socket.on(
    "chat:join",
    async (payload: JoinGroupPayload, callback?: (result: object) => void) => {
      try {
        await chatServices.getMembership(payload.groupId, user.id);

        await socket.join(`chat:${payload.groupId}`);

        callback?.({
          success: true,
          message: "Joined chat group",
        });
      } catch (error) {
        callback?.({
          success: false,
          message:
            error instanceof Error ? error.message : "Unable to join chat",
        });
      }
    },
  );

  // Leave a course chat room.
  socket.on("chat:leave", async (payload: JoinGroupPayload) => {
    await socket.leave(`chat:${payload.groupId}`);
  });

  // Send a new message.
  socket.on(
    "message:send",
    async (
      payload: SendMessagePayload,
      callback?: (result: object) => void,
    ) => {
      try {
        // Same validation as the REST endpoint (content/attachment/URL rules).
        const parsed = createMessageSchema.safeParse({
          content: payload?.content,
          type: payload?.type,
          replyToMessageId: payload?.replyToMessageId ?? null,
          attachment: payload?.attachment ?? null,
        });

        if (!parsed.success) {
          throw new Error(parsed.error.issues[0]?.message ?? "Invalid message");
        }

        const savedMessage = await chatServices.createMessage(
          payload.groupId,
          user.id,
          parsed.data,
        );

        io.to(`chat:${payload.groupId}`).emit("message:new", savedMessage);
        void notifyUnread(io, payload.groupId, user.id);

        callback?.({
          success: true,
          data: savedMessage,
        });
      } catch (error) {
        callback?.({
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Message could not be sent",
        });
      }
    },
  );

  // Edit an existing message.
  socket.on(
    "message:edit",
    async (
      payload: {
        messageId: string;
        content: string;
      },
      callback?: (result: object) => void,
    ) => {
      try {
        const updatedMessage = await chatServices.editMessage(
          payload.messageId,
          user.id,
          { content: payload.content },
        );

        io.to(`chat:${updatedMessage.chatGroupId}`).emit(
          "message:updated",
          updatedMessage,
        );

        callback?.({
          success: true,
          data: updatedMessage,
        });
      } catch (error) {
        callback?.({
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Message could not be updated",
        });
      }
    },
  );

  // Delete an existing message.
  socket.on(
    "message:delete",
    async (
      payload: { messageId: string },
      callback?: (result: object) => void,
    ) => {
      try {
        const deletedMessage = await chatServices.deleteMessage(
          payload.messageId,
          user.id,
        );

        io.to(`chat:${deletedMessage.chatGroupId}`).emit(
          "message:deleted",
          deletedMessage,
        );

        void notifyUnread(io, deletedMessage.chatGroupId);

        callback?.({
          success: true,
          data: deletedMessage,
        });
      } catch (error) {
        callback?.({
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Message could not be deleted",
        });
      }
    },
  );

  // Mark messages as read.
  socket.on(
    "message:read",
    async (
      payload: ReadMessagePayload,
      callback?: (result: object) => void,
    ) => {
      try {
        const receipts = await chatServices.markMessagesRead(
          payload.groupId,
          user.id,
          payload.messageIds,
        );

        // Notify other members of the group.
        socket.to(`chat:${payload.groupId}`).emit("message:read:updated", {
          userId: user.id,
          receipts,
        });

        // Keep this user's other tabs and devices in step
        io.to(`user:${user.id}`).emit("chat:unread", {
          groupId: payload.groupId,
        });

        callback?.({
          success: true,
          data: receipts,
        });
      } catch (error) {
        callback?.({
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Read receipts could not be updated",
        });
      }
    },
  );

  // Mark every unread message in a room as read (sent when the room is opened).
  socket.on(
    "chat:read-all",
    async (payload: JoinGroupPayload, callback?: (result: object) => void) => {
      try {
        const receipts = await markGroupRead(payload.groupId, user.id);

        if (receipts.length) {
          socket.to(`chat:${payload.groupId}`).emit("message:read:updated", {
            userId: user.id,
            receipts,
          });
          io.to(`user:${user.id}`).emit("chat:unread", {
            groupId: payload.groupId,
          });
        }

        callback?.({ success: true, data: receipts });
      } catch (error) {
        callback?.({
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Read receipts could not be updated",
        });
      }
    },
  );

  // Typing indicator.
  socket.on("typing:start", async (payload: TypingPayload) => {
    try {
      await chatServices.getMembership(payload.groupId, user.id);

      socket.to(`chat:${payload.groupId}`).emit("typing:start", {
        userId: user.id,
        groupId: payload.groupId,
      });
    } catch {
      emitError(socket, "typing:start", "You are not a member of this group");
    }
  });

  socket.on("typing:stop", async (payload: TypingPayload) => {
    try {
      await chatServices.getMembership(payload.groupId, user.id);

      socket.to(`chat:${payload.groupId}`).emit("typing:stop", {
        userId: user.id,
        groupId: payload.groupId,
      });
    } catch {
      // Ignore unauthorized typing-stop events.
    }
  });
};
