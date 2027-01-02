import { z } from "zod";
import config from "../../config";
import {
  CHAT_FILE_RULES,
  MAX_CHAT_FILE_SIZE,
  getExtension,
} from "./chat.upload.rules";

export const createChatGroupSchema = z.object({
  offeredCourseId: z.uuid("A valid offered course id is required"),
});

export const sendMessageSchema = z
  .object({
    content: z.string().trim().max(10000).optional(),
    type: z.enum(["TEXT", "IMAGE", "FILE"]).default("TEXT"),
    fileUrl: z.string().optional(),
    fileName: z.string().max(255).optional(),
    replyToMessageId: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "TEXT" && !data.content) {
      ctx.addIssue({
        code: "custom",
        path: ["content"],
        message: "Message content is required",
      });
    }

    if (["IMAGE", "FILE"].includes(data.type) && !data.fileUrl) {
      ctx.addIssue({
        code: "custom",
        path: ["fileUrl"],
        message: "File URL is required",
      });
    }
  });

export const groupIdSchema = z.object({
  groupId: z.string(),
});

export const messageIdSchema = z.object({
  messageId: z.string(),
});

/** Only URLs on our own Cloudinary account/chat folder are accepted. */
export const isChatFileUrl = (url: string) => {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      u.hostname === "res.cloudinary.com" &&
      u.pathname.startsWith(`/${config.cloudinary_cloud_name}/`) &&
      u.pathname.includes("/university/chat/")
    );
  } catch {
    return false;
  }
};

export const attachmentSchema = z.object({
  fileUrl: z.string().max(2048).refine(isChatFileUrl, "Invalid file URL"),
  filePublicId: z.string().min(1).max(512).startsWith("university/chat/"),
  fileName: z.string().min(1).max(255),
  fileMimeType: z.string().max(150),
  fileSize: z.number().int().positive().max(MAX_CHAT_FILE_SIZE),
  fileResourceType: z.enum(["image", "video", "raw"]),
}).superRefine((a, ctx) => {
  const rule = CHAT_FILE_RULES[getExtension(a.fileName)];
  if (!rule || rule.resourceType !== a.fileResourceType || !rule.mimes.includes(a.fileMimeType)) {
    ctx.addIssue({ code: "custom", path: ["fileName"], message: "Unsupported file type" });
  }
});

export const createMessageSchema = z
  .object({
    content: z.string().trim().max(5000).optional(),
    type: z.enum(["TEXT", "IMAGE", "FILE"]).default("TEXT"),
    replyToMessageId: z.string().optional().nullable(),
    attachment: attachmentSchema.optional().nullable(),
    // Becomes the id of the message, so a repeated send cannot save it twice
    clientId: z.uuid().optional(),
  })
  .superRefine((d, ctx) => {
    if (!d.attachment && !d.content) {
      ctx.addIssue({ code: "custom", path: ["content"], message: "Message content is required" });
    }
  });


export const updateMessageSchema = z.object({
  content: z.string().trim().min(1).max(5000),
});

export const messagePaginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const chatFilesQuerySchema = messagePaginationSchema.extend({
  // media: photos and videos. document: PDF, Word, Excel and ZIP
  kind: z.enum(["media", "document"]).default("media"),
});

export type ChatFilesQuery = z.infer<typeof chatFilesQuerySchema>;

export const updateGroupPolicySchema = z.object({
  messagePolicy: z.enum([
    "ALL_MEMBERS",
    "SPECIFIC_STUDENTS",
    "ADMIN_AND_MODERATOR_ONLY",
    "ADMIN_ONLY",
  ]),
});

export const muteGroupSchema = z.object({
  duration: z.enum(["8_HOURS", "1_WEEK", "ALWAYS"]).nullable(),
});

export type MuteDuration = z.infer<typeof muteGroupSchema>["duration"];

export const updateMemberPermissionSchema = z.object({
  canSendMessage: z.boolean(),
});

export const assignModeratorSchema = z.object({
  memberId: z.string(),
});

export const markMessagesReadSchema = z.object({
  messageIds: z.array(z.string()).min(1).max(100),
});

export type CreateMessageInput = z.infer<typeof createMessageSchema>;

export type UpdateMessageInput = z.infer<typeof updateMessageSchema>;
