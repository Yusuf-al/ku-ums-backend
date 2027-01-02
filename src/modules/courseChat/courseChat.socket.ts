import { pushChatMessage } from "../notification/notification.push";
import type { Socket, Server } from "socket.io";
import { onSafe } from "../../socket/onSafe";
import { emitToRooms, emitToUsers } from "../../socket/socket.emitter";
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

export const registerCourseChatEvents = (_io: Server, socket: Socket) => {
  const user = socket.data.user as SocketUser;

  // Join an authorized course chat room.
  onSafe(
    socket,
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
  onSafe(socket, "chat:leave", async (payload: JoinGroupPayload) => {
    await socket.leave(`chat:${payload.groupId}`);
  });

  // Send a new message.
  onSafe(
    socket,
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
          clientId: payload?.clientId,
        });

        if (!parsed.success) {
          throw new Error(parsed.error.issues[0]?.message ?? "Invalid message");
        }

        const savedMessage = await chatServices.createMessage(
          payload.groupId,
          user.id,
          parsed.data,
        );

        void emitToRooms(
          [`chat:${payload.groupId}`],
          "message:new",
          savedMessage,
        );
        void notifyUnread(payload.groupId, user.id);
        void pushChatMessage(payload.groupId, savedMessage);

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
  onSafe(
    socket,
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

        void emitToRooms(
          [`chat:${updatedMessage.chatGroupId}`],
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
  onSafe(
    socket,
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

        void emitToRooms(
          [`chat:${deletedMessage.chatGroupId}`],
          "message:deleted",
          deletedMessage,
        );

        void notifyUnread(deletedMessage.chatGroupId);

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
  onSafe(
    socket,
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
        void emitToRooms(
          [`chat:${payload.groupId}`],
          "message:read:updated",
          {
            userId: user.id,
            receipts,
          },
          socket,
        );

        // Keep this user's other tabs and devices in step
        void emitToUsers([user.id], "chat:unread", {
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
  onSafe(
    socket,
    "chat:read-all",
    async (payload: JoinGroupPayload, callback?: (result: object) => void) => {
      try {
        const receipts = await markGroupRead(payload.groupId, user.id);

        if (receipts.length) {
          void emitToRooms(
            [`chat:${payload.groupId}`],
            "message:read:updated",
            {
              userId: user.id,
              receipts,
            },
            socket,
          );
          void emitToUsers([user.id], "chat:unread", {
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
  onSafe(socket, "typing:start", async (payload: TypingPayload) => {
    try {
      await chatServices.getMembership(payload.groupId, user.id);

      void emitToRooms(
        [`chat:${payload.groupId}`],
        "typing:start",
        {
          userId: user.id,
          groupId: payload.groupId,
        },
        socket,
      );
    } catch {
      emitError(socket, "typing:start", "You are not a member of this group");
    }
  });

  onSafe(socket, "typing:stop", async (payload: TypingPayload) => {
    try {
      await chatServices.getMembership(payload.groupId, user.id);

      void emitToRooms(
        [`chat:${payload.groupId}`],
        "typing:stop",
        {
          userId: user.id,
          groupId: payload.groupId,
        },
        socket,
      );
    } catch {
      // Ignore unauthorized typing-stop events.
    }
  });
};
