import { z } from "zod";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { lockCourseLists, ON_COURSE_LIST } from "../../utils/termLifecycle";
import { canMemberSendMessage } from "./courseChat.interface";
import {
  ChatFilesQuery,
  CreateMessageInput,
  sendMessageSchema,
  UpdateMessageInput,
} from "./courseChat.validation";
import {
  ChatGroupRole,
  ChatMemberStatus,
  ChatMessagePolicy,
  ChatMessageType,
  Prisma,
} from "../../../generated/prisma/client";

type TransactionClient = Prisma.TransactionClient;

const createCourseChatGroup = async (
  offeredCourseId: string,
  teacherId: string,
) => {
  return prisma.$transaction(async (tx) => {
    // Students who register from now on are added by their registration
    await lockCourseLists(tx, [offeredCourseId], "UPDATE");

    const offeredCourse = await tx.offeredCourse.findUnique({
      where: { id: offeredCourseId },
      include: {
        course: true,
        instructors: {
          include: {
            teacher: { select: { userId: true } },
          },
        },
        studentRegistrations: {
          where: ON_COURSE_LIST,
          include: {
            registration: {
              include: {
                student: { select: { userId: true } },
              },
            },
          },
        },
      },
    });

    if (!offeredCourse) {
      throw AppError.notFound("Offered course not found");
    }
    if (!offeredCourse.instructors.some((i) => i.teacherId === teacherId)) {
      throw AppError.forbidden("You are not assigned to this offered course");
    }

    const group = await tx.chatGroup.upsert({
      where: { offeredCourseId },
      update: {},
      create: {
        offeredCourseId,
        name: `${offeredCourse.course.courseCode} - ${offeredCourse.course.title}`,
        policy: {
          create: { messagePolicy: "ALL_MEMBERS" },
        },
      },
    });

    const teacherIds = offeredCourse.instructors.map((i) => i.teacher.userId);
    const studentIds = offeredCourse.studentRegistrations.map(
      (r) => r.registration.student.userId,
    );

    // Insert anyone who isn't already a member; existing rows are left alone.
    await tx.chatGroupMember.createMany({
      data: [
        ...teacherIds.map((userId) => ({
          chatGroupId: group.id,
          userId,
          role: "ADMIN" as const,
        })),
        ...studentIds.map((userId) => ({
          chatGroupId: group.id,
          userId,
          role: "MEMBER" as const,
        })),
      ],
      skipDuplicates: true,
    });

    // Make sure assigned teachers are ADMIN and ACTIVE, even if they
    // already existed with another role or status.
    await tx.chatGroupMember.updateMany({
      where: { chatGroupId: group.id, userId: { in: teacherIds } },
      data: { role: "ADMIN", status: "ACTIVE" },
    });
    // ---- END NEW CODE ----

    return group;
  });
};

const updateMemberMessagingPermission = async (
  chatGroupId: string,
  memberId: string,
  actorUserId: string,
  canSendMessage: boolean,
) => {
  const actor = await prisma.chatGroupMember.findUnique({
    where: {
      chatGroupId_userId: {
        chatGroupId,
        userId: actorUserId,
      },
    },
  });

  if (
    !actor ||
    actor.status !== "ACTIVE" ||
    !["ADMIN", "MODERATOR"].includes(actor.role)
  ) {
    throw AppError.forbidden("You cannot manage messaging permissions");
  }

  const target = await prisma.chatGroupMember.findFirst({
    where: {
      id: memberId,
      chatGroupId,
      status: "ACTIVE",
      role: "MEMBER",
    },
  });

  if (!target) {
    throw AppError.notFound("Active student member not found");
  }

  return prisma.chatGroupMember.update({
    where: { id: memberId },
    data: { canSendMessage },
  });
};

const sendGroupMessage = async (
  chatGroupId: string,
  userId: string,
  payload: z.infer<typeof sendMessageSchema>,
) => {
  return prisma.$transaction(async (tx) => {
    const membership = await tx.chatGroupMember.findUnique({
      where: {
        chatGroupId_userId: {
          chatGroupId,
          userId,
        },
      },
      include: {
        chatGroup: {
          include: {
            policy: true,
          },
        },
      },
    });

    if (
      !membership ||
      membership.status !== "ACTIVE" ||
      !membership.chatGroup.isActive
    ) {
      throw AppError.forbidden("You are not an active member of this group");
    }

    const policy = membership.chatGroup.policy?.messagePolicy;

    if (!policy) {
      throw AppError.badRequest("Group messaging policy is not configured");
    }

    const allowed = canMemberSendMessage({
      role: membership.role,
      policy,
      canSendMessage: membership.canSendMessage,
    });

    if (!allowed) {
      throw AppError.forbidden("You do not have permission to send messages");
    }

    if (payload.replyToMessageId) {
      const parentMessage = await tx.chatMessage.findFirst({
        where: {
          id: payload.replyToMessageId,
          chatGroupId,
          deletedAt: null,
        },
      });

      if (!parentMessage) {
        throw AppError.badRequest("Reply message does not exist in this group");
      }
    }

    return tx.chatMessage.create({
      data: {
        chatGroupId,
        senderId: membership.id,
        content: payload.content,
        type: payload.type,
        fileUrl: payload.fileUrl,
        fileName: payload.fileName,
        replyToMessageId: payload.replyToMessageId ?? null,
      },
      include: {
        sender: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                profileImage: true,
              },
            },
          },
        },
        replyTo: true,
      },
    });
  });
};

const markMessagesAsSeen = async (
  chatGroupId: string,
  userId: string,
  messageIds: string[],
) => {
  return prisma.$transaction(async (tx) => {
    const member = await tx.chatGroupMember.findUnique({
      where: {
        chatGroupId_userId: {
          chatGroupId,
          userId,
        },
      },
    });

    if (!member || member.status !== "ACTIVE") {
      throw AppError.forbidden("You are not an active group member");
    }

    const messages = await tx.chatMessage.findMany({
      where: {
        id: { in: messageIds },
        chatGroupId,
        deletedAt: null,
        senderId: { not: member.id },
      },
      select: { id: true },
    });

    await tx.messageReadReceipt.createMany({
      data: messages.map((message) => ({
        messageId: message.id,
        memberId: member.id,
      })),
      skipDuplicates: true,
    });

    return {
      message: "Messages marked as seen",
      totalSeen: messages.length,
    };
  });
};

const messageInclude = {
  sender: {
    // When somebody muted the chat is nobody else's business
    omit: { mutedUntil: true },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          profileImage: true,
          role: true,
        },
      },
    },
  },
  replyTo: {
    select: {
      id: true,
      content: true,
      senderId: true,
      type: true,
      fileName: true,
      sender: {
        select: {
          user: { select: { id: true, name: true } },
        },
      },
    },
  },
  readReceipts: {
    select: {
      memberId: true,
      seenAt: true,
    },
  },
} satisfies Prisma.ChatMessageInclude;

const getMembership = async (groupId: string, userId: string) => {
  const membership = await prisma.chatGroupMember.findFirst({
    where: {
      chatGroupId: groupId,
      userId,
      status: ChatMemberStatus.ACTIVE,
      chatGroup: {
        isActive: true,
      },
    },
    include: {
      chatGroup: {
        include: {
          policy: true,
        },
      },
    },
  });

  if (!membership) {
    throw AppError.forbidden("You are not an active member of this group");
  }

  return membership;
};

const canSendMessage = (
  role: ChatGroupRole,
  canSend: boolean,
  policy: ChatMessagePolicy,
) => {
  if (role === ChatGroupRole.ADMIN) return true;

  switch (policy) {
    case ChatMessagePolicy.ALL_MEMBERS:
    case ChatMessagePolicy.SPECIFIC_STUDENTS:
      return role === ChatGroupRole.MODERATOR || canSend;

    case ChatMessagePolicy.ADMIN_AND_MODERATOR_ONLY:
      return role === ChatGroupRole.MODERATOR;

    case ChatMessagePolicy.ADMIN_ONLY:
      return false;

    default:
      return false;
  }
};

const verifySendPermission = async (groupId: string, userId: string) => {
  const membership = await getMembership(groupId, userId);

  const policy =
    membership.chatGroup.policy?.messagePolicy ?? ChatMessagePolicy.ALL_MEMBERS;

  const allowed = canMemberSendMessage({
    role: membership.role,
    policy,
    canSendMessage: membership.canSendMessage,
  });

  if (!allowed) {
    throw AppError.forbidden("You are not allowed to send messages");
  }

  return membership;
};

const createMessage = async (
  groupId: string,
  userId: string,
  payload: CreateMessageInput,
) => {
  const membership = await verifySendPermission(groupId, userId);

  if (payload.replyToMessageId) {
    const replyMessage = await prisma.chatMessage.findFirst({
      where: {
        id: payload.replyToMessageId,
        chatGroupId: groupId,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (!replyMessage) {
      throw AppError.notFound("Reply message not found in this group");
    }
  }

  const attachment = payload.attachment ?? null;

  if (attachment) {
    // The file must live in THIS group's folder, under the matching Cloudinary resource type.
    const folder = `university/chat/${groupId}/`;
    if (
      !attachment.filePublicId.startsWith(folder) ||
      !attachment.fileUrl.includes(`/${attachment.fileResourceType}/upload/`) ||
      !attachment.fileUrl.includes(attachment.filePublicId)
    ) {
      throw AppError.badRequest(
        "Attachment does not belong to this chat group",
      );
    }
  }

  const create = prisma.chatMessage.create({
    data: {
      ...(payload.clientId ? { id: payload.clientId } : {}),
      chatGroupId: groupId,
      senderId: membership.id,
      content: payload.content ?? "",
      type: (attachment
        ? attachment.fileResourceType === "image"
          ? "IMAGE"
          : "FILE"
        : "TEXT") as ChatMessageType,
      replyToMessageId: payload.replyToMessageId ?? null,
      ...(attachment
        ? {
            fileUrl: attachment.fileUrl,
            filePublicId: attachment.filePublicId,
            fileName: attachment.fileName,
            fileMimeType: attachment.fileMimeType,
            fileSize: attachment.fileSize,
            fileResourceType: attachment.fileResourceType,
          }
        : {}),
    },
    include: messageInclude,
  });

  try {
    return await create;
  } catch (error) {
    const isRepeat =
      payload.clientId &&
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002";
    if (!isRepeat) throw error;

    // The app did not get our answer and sent the message again
    const saved = await prisma.chatMessage.findFirst({
      where: {
        id: payload.clientId,
        chatGroupId: groupId,
        senderId: membership.id,
        deletedAt: null,
      },
      include: messageInclude,
    });
    if (!saved) throw AppError.badRequest("Message could not be sent");
    return saved;
  }
};

const getMessages = async (
  groupId: string,
  userId: string,
  limit: number,
  cursor?: string,
) => {
  await getMembership(groupId, userId);

  const messages = await prisma.chatMessage.findMany({
    where: {
      chatGroupId: groupId,
      deletedAt: null,
    },
    take: limit + 1,
    ...(cursor
      ? {
          cursor: { id: cursor },
          skip: 1,
        }
      : {}),
    orderBy: {
      createdAt: "desc",
    },
    include: messageInclude,
  });

  const hasMore = messages.length > limit;

  if (hasMore) messages.pop();

  return {
    messages: messages.reverse(),
    nextCursor: hasMore ? (messages[0]?.id ?? null) : null,
    hasMore,
  };
};

/** Files shared in a chat, newest first. Members only. */
const getFiles = async (
  groupId: string,
  userId: string,
  { kind, limit, cursor }: ChatFilesQuery,
) => {
  await getMembership(groupId, userId);

  const files = await prisma.chatMessage.findMany({
    where: {
      chatGroupId: groupId,
      deletedAt: null,
      filePublicId: { not: null },
      fileResourceType:
        kind === "media" ? { in: ["image", "video"] } : { equals: "raw" },
    },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      fileUrl: true,
      fileName: true,
      fileMimeType: true,
      fileSize: true,
      fileResourceType: true,
      createdAt: true,
      sender: { select: { user: { select: { id: true, name: true } } } },
    },
  });

  const hasMore = files.length > limit;
  if (hasMore) files.pop();

  return {
    files,
    nextCursor: hasMore ? (files[files.length - 1]?.id ?? null) : null,
  };
};

const editMessage = async (
  messageId: string,
  userId: string,
  payload: UpdateMessageInput,
) => {
  const message = await prisma.chatMessage.findFirst({
    where: {
      id: messageId,
      deletedAt: null,
      sender: {
        userId,
        status: ChatMemberStatus.ACTIVE,
      },
    },
    include: {
      sender: true,
    },
  });

  if (!message) {
    throw AppError.notFound("Message not found or permission denied");
  }

  if (message.type !== "TEXT") {
    throw AppError.badRequest("Only text messages can be edited");
  }

  return prisma.chatMessage.update({
    where: { id: messageId },
    data: {
      content: payload.content,
      editedAt: new Date(),
    },
    include: messageInclude,
  });
};

const deleteMessage = async (messageId: string, userId: string) => {
  const message = await prisma.chatMessage.findFirst({
    where: {
      id: messageId,
      deletedAt: null,
    },
    include: {
      sender: true,
    },
  });

  if (!message) {
    throw AppError.notFound("Message not found");
  }

  const membership = await getMembership(message.chatGroupId, userId);

  const isSender = message.sender.userId === userId;
  const isAdmin = membership.role === ChatGroupRole.ADMIN;

  if (!isSender && !isAdmin) {
    throw AppError.forbidden("You cannot delete this message");
  }

  return prisma.chatMessage.update({
    where: { id: messageId },
    data: {
      deletedAt: new Date(),
      content: "",
    },
    select: {
      id: true,
      chatGroupId: true,
      deletedAt: true,
    },
  });
};

const updateGroupPolicy = async (
  groupId: string,
  userId: string,
  policy: ChatMessagePolicy,
) => {
  const membership = await getMembership(groupId, userId);

  if (
    membership.role !== ChatGroupRole.ADMIN &&
    membership.role !== ChatGroupRole.MODERATOR
  ) {
    throw AppError.forbidden("You cannot manage group policies");
  }

  return prisma.chatGroupPolicy.upsert({
    where: { chatGroupId: groupId },
    create: {
      chatGroupId: groupId,
      messagePolicy: policy,
      updatedById: userId,
    },
    update: {
      messagePolicy: policy,
      updatedById: userId,
    },
  });
};

const updateMemberPermission = async (
  groupId: string,
  userId: string,
  memberId: string,
  canSend: boolean,
) => {
  const requester = await getMembership(groupId, userId);

  if (
    requester.role !== ChatGroupRole.ADMIN &&
    requester.role !== ChatGroupRole.MODERATOR
  ) {
    throw AppError.forbidden("You cannot update member permissions");
  }

  const target = await prisma.chatGroupMember.findFirst({
    where: {
      id: memberId,
      chatGroupId: groupId,
      status: ChatMemberStatus.ACTIVE,
      role: ChatGroupRole.MEMBER,
    },
  });

  if (!target) {
    throw AppError.notFound("Active student member not found");
  }

  return prisma.chatGroupMember.update({
    where: { id: memberId },
    data: { canSendMessage: canSend },
  });
};

const assignModerator = async (
  groupId: string,
  userId: string,
  memberId: string,
) => {
  const requester = await getMembership(groupId, userId);

  if (requester.role !== ChatGroupRole.ADMIN) {
    throw AppError.forbidden("Only group admins can assign moderators");
  }

  return prisma.$transaction(async (tx: TransactionClient) => {
    const target = await tx.chatGroupMember.findFirst({
      where: {
        id: memberId,
        chatGroupId: groupId,
        status: ChatMemberStatus.ACTIVE,
        role: ChatGroupRole.MEMBER,
      },
    });

    if (!target) {
      throw AppError.notFound("Eligible student member not found");
    }

    await tx.chatGroupMember.updateMany({
      where: {
        chatGroupId: groupId,
        role: ChatGroupRole.MODERATOR,
        status: ChatMemberStatus.ACTIVE,
      },
      data: {
        role: ChatGroupRole.MEMBER,
      },
    });

    return tx.chatGroupMember.update({
      where: { id: memberId },
      data: {
        role: ChatGroupRole.MODERATOR,
      },
    });
  });
};

const markMessagesRead = async (
  groupId: string,
  userId: string,
  messageIds: string[],
) => {
  const membership = await getMembership(groupId, userId);

  const messages = await prisma.chatMessage.findMany({
    where: {
      id: { in: messageIds },
      chatGroupId: groupId,
      deletedAt: null,
      senderId: { not: membership.id },
    },
    select: { id: true },
  });

  if (messages.length === 0) return [];

  await prisma.messageReadReceipt.createMany({
    data: messages.map((message) => ({
      messageId: message.id,
      memberId: membership.id,
    })),
    skipDuplicates: true,
  });

  return prisma.messageReadReceipt.findMany({
    where: {
      memberId: membership.id,
      messageId: { in: messages.map((message) => message.id) },
    },
    select: {
      messageId: true,
      memberId: true,
      seenAt: true,
    },
  });
};

const memberUserSelect = {
  id: true,
  name: true,
  profileImage: true,
  role: true,
} satisfies Prisma.UserSelect;

const getGroupByCourse = async (courseId: string, userId: string) => {
  const membership = await prisma.chatGroupMember.findFirst({
    where: {
      userId,
      status: ChatMemberStatus.ACTIVE,
      chatGroup: { isActive: true, offeredCourseId: courseId },
    },
    orderBy: { chatGroup: { createdAt: "desc" } }, // latest term if retaken
    include: {
      user: { select: memberUserSelect },
      chatGroup: { include: { policy: true } },
    },
  });

  if (!membership) {
    throw AppError.notFound("No chat group found for this course");
  }

  const { chatGroup, ...myMembership } = membership;
  return {
    id: chatGroup.id,
    name: chatGroup.name,
    offeredCourseId: chatGroup.offeredCourseId,
    isActive: chatGroup.isActive,
    policy: chatGroup.policy
      ? { messagePolicy: chatGroup.policy.messagePolicy }
      : null,
    myMembership,
  };
};

const getMembers = async (groupId: string, userId: string) => {
  await getMembership(groupId, userId); // must be an active member
  return prisma.chatGroupMember.findMany({
    where: { chatGroupId: groupId, status: ChatMemberStatus.ACTIVE },
    omit: { mutedUntil: true },
    include: { user: { select: memberUserSelect } },
  });
};

export const chatServices = {
  createCourseChatGroup,
  getMembership,
  verifySendPermission,
  createMessage,
  getMessages,
  getFiles,
  editMessage,
  deleteMessage,
  updateGroupPolicy,
  updateMemberPermission,
  assignModerator,
  markMessagesRead,
  getGroupByCourse,
  getMembers,
};
