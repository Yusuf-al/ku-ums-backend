import { prisma } from "../../lib/prisma";
import { emitToUsers } from "../../socket/socket.emitter";
import { chatServices } from "./courseChat.service";
import { MuteDuration } from "./courseChat.validation";

// Unread = not deleted, not sent by me, and I have no read receipt for it.
// The sender's role does not matter.
const unreadFor = (chatGroupId: string, memberId: string) => ({
  chatGroupId,
  deletedAt: null,
  senderId: { not: memberId },
  readReceipts: { none: { memberId } },
});

export const getUnreadCounts = async (userId: string) => {
  const memberships = await prisma.chatGroupMember.findMany({
    where: { userId, status: "ACTIVE", chatGroup: { isActive: true } },
    select: {
      id: true,
      chatGroupId: true,
      mutedUntil: true,
      chatGroup: { select: { offeredCourseId: true } },
    },
  });

  if (!memberships.length) return [];

  const rows = await prisma.chatMessage.groupBy({
    by: ["chatGroupId"],
    where: { OR: memberships.map((m) => unreadFor(m.chatGroupId, m.id)) },
    _count: { _all: true },
  });

  const counts = new Map(rows.map((r) => [r.chatGroupId, r._count._all]));

  return memberships.map((m) => ({
    groupId: m.chatGroupId,
    offeredCourseId: m.chatGroup.offeredCourseId,
    unreadCount: counts.get(m.chatGroupId) ?? 0,
    mutedUntil: m.mutedUntil && m.mutedUntil > new Date() ? m.mutedUntil : null,
  }));
};

export const markGroupRead = async (groupId: string, userId: string) => {
  const member = await chatServices.getMembership(groupId, userId);

  const unread = await prisma.chatMessage.findMany({
    where: unreadFor(groupId, member.id),
    select: { id: true },
  });

  if (!unread.length) return [];

  return prisma.messageReadReceipt.createManyAndReturn({
    data: unread.map((m) => ({ messageId: m.id, memberId: member.id })),
    skipDuplicates: true,
    select: { messageId: true, memberId: true, seenAt: true },
  });
};

const HOUR_MS = 3_600_000;
const MUTE_MS = { "8_HOURS": 8 * HOUR_MS, "1_WEEK": 7 * 24 * HOUR_MS };
/** "Always" needs no second column */
const ALWAYS = new Date("9999-12-31T00:00:00.000Z");

/** No alert on my phones for this group. Null switches them on again */
export const muteGroup = async (
  groupId: string,
  userId: string,
  duration: MuteDuration,
) => {
  const member = await chatServices.getMembership(groupId, userId);
  const mutedUntil =
    duration === null
      ? null
      : duration === "ALWAYS"
        ? ALWAYS
        : new Date(Date.now() + MUTE_MS[duration]);

  return prisma.chatGroupMember.update({
    where: { id: member.id },
    data: { mutedUntil },
    select: { mutedUntil: true },
  });
};

// Tell members' open tabs to refetch their counts, wherever they are in the app
export const notifyUnread = async (
  groupId: string,
  exceptUserId?: string,
) => {
  try {
    const members = await prisma.chatGroupMember.findMany({
      where: {
        chatGroupId: groupId,
        status: "ACTIVE",
        ...(exceptUserId ? { userId: { not: exceptUserId } } : {}),
      },
      select: { userId: true },
    });

    if (!members.length) return;

    await emitToUsers(
      members.map((m) => m.userId),
      "chat:unread",
      { groupId },
    );
  } catch (error) {
    // A badge refresh must never fail the send/delete that triggered it
    console.error("Unread notification failed:", error);
  }
};
