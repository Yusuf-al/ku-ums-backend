import { z } from "zod";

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

export const createMessageSchema = z.object({
  content: z.string().trim().min(1).max(5000),
  type: z.enum(["TEXT", "IMAGE", "FILE"]).default("TEXT"),
  replyToMessageId: z.string().optional().nullable(),
});

export const updateMessageSchema = z.object({
  content: z.string().trim().min(1).max(5000),
});

export const messagePaginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const updateGroupPolicySchema = z.object({
  messagePolicy: z.enum([
    "ALL_MEMBERS",
    "SPECIFIC_STUDENTS",
    "ADMIN_AND_MODERATOR_ONLY",
    "ADMIN_ONLY",
  ]),
});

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
