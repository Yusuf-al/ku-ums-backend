import {
  ChatGroupRole,
  ChatMessagePolicy,
} from "../../../generated/prisma/client";

type CanSendMessageParams = {
  role: ChatGroupRole;
  policy: ChatMessagePolicy;
  canSendMessage: boolean;
};

export const canMemberSendMessage = ({
  role,
  policy,
  canSendMessage,
}: CanSendMessageParams): boolean => {
  if (role === "ADMIN") {
    return true;
  }

  switch (policy) {
    case "ALL_MEMBERS":
      return true;
    case "SPECIFIC_STUDENTS":
      return role === "MODERATOR" || canSendMessage;

    case "ADMIN_AND_MODERATOR_ONLY":
      return role === "MODERATOR";

    case "ADMIN_ONLY":
      return false;

    default:
      return false;
  }
};

export interface SocketUser {
  id: string;
}

export interface JoinGroupPayload {
  groupId: string;
}

export interface SendMessagePayload {
  groupId: string;
  content?: string;
  type?: "TEXT" | "IMAGE" | "FILE";
  replyToMessageId?: string | null;
  attachment?: ChatAttachmentPayload | null;
  /** Made by the app. Sending the same one twice saves the message once. */
  clientId?: string;
}

export interface ReadMessagePayload {
  groupId: string;
  messageIds: string[];
}

export interface TypingPayload {
  groupId: string;
}

export interface ChatAttachmentPayload {
  fileUrl: string;
  filePublicId: string;
  fileName: string;
  fileMimeType: string;
  fileSize: number;
  fileResourceType: "image" | "video" | "raw";
}
