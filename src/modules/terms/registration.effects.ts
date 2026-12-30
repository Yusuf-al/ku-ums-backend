import { ChatMemberStatus, Prisma } from "../../../generated/prisma/client";
import { emitToUsers } from "../../socket/socket.emitter";

// What a registration changes outside the registration itself. Everything runs in
// the transaction of the registration and can safely run again: rows that already
// exist are kept.

type Tx = Prisma.TransactionClient;

export interface IChatChange {
  userId: string;
  groupId: string;
}

const MISSED_CLASS_REMARK = "Class held before registration";

/** Classes whose attendance was taken without the student count as absent */
const recordMissedClasses = (tx: Tx, registrationIds: string[]) => {
  const now = new Date();

  return tx.$executeRaw`
    INSERT INTO "student_attendances"
      ("id", "classSessionId", "studentId", "status", "remarks", "source",
       "markedAt", "createdAt", "updatedAt")
    SELECT gen_random_uuid()::text, session."id", registration."studentId",
      'ABSENT', ${MISSED_CLASS_REMARK}, 'SYSTEM', ${now}, ${now}, ${now}
    FROM "student_term_registrations" registration
    JOIN "student_term_registration_courses" course
      ON course."registrationId" = registration."id"
    JOIN "class_schedules" schedule
      ON schedule."offeredCourseId" = course."offeredCourseId"
    JOIN "class_sessions" session
      ON session."classScheduleId" = schedule."id"
    WHERE registration."id" = ANY(${registrationIds})
      AND session."attendanceSubmittedAt" IS NOT NULL
    ON CONFLICT ("classSessionId", "studentId") DO NOTHING`;
};

/** New members, and former ones whose registration counts again */
const joinChatGroups = (tx: Tx, registrationIds: string[]) => {
  const now = new Date();

  return tx.$queryRaw<IChatChange[]>`
    INSERT INTO "chat_group_members"
      ("id", "chatGroupId", "userId", "role", "status", "joinedAt",
       "createdAt", "updatedAt")
    SELECT gen_random_uuid()::text, chat."id", student."userId",
      'MEMBER', 'ACTIVE', ${now}, ${now}, ${now}
    FROM "student_term_registrations" registration
    JOIN "students" student ON student."id" = registration."studentId"
    JOIN "student_term_registration_courses" course
      ON course."registrationId" = registration."id"
    JOIN "chat_groups" chat
      ON chat."offeredCourseId" = course."offeredCourseId"
    WHERE registration."id" = ANY(${registrationIds})
    ON CONFLICT ("chatGroupId", "userId") DO UPDATE
      SET "status" = 'ACTIVE', "removedAt" = NULL, "updatedAt" = EXCLUDED."updatedAt"
      WHERE "chat_group_members"."status" <> 'ACTIVE'
    RETURNING "userId", "chatGroupId" AS "groupId"`;
};

/** Registered or approved */
export const enterCourses = async (tx: Tx, registrationIds: string[]) => {
  if (!registrationIds.length) return [];

  await recordMissedClasses(tx, registrationIds);
  return joinChatGroups(tx, registrationIds);
};

/** Rejected or cancelled. Messages and attendance records are kept */
export const leaveCourses = async (
  tx: Tx,
  registrationIds: string[],
): Promise<IChatChange[]> => {
  const registrations = await tx.studentTermRegistration.findMany({
    where: { id: { in: registrationIds } },
    select: {
      student: { select: { userId: true } },
      courses: { select: { offeredCourseId: true } },
    },
  });
  if (!registrations.length) return [];

  const left = await tx.chatGroupMember.updateManyAndReturn({
    where: {
      status: ChatMemberStatus.ACTIVE,
      OR: registrations.map(({ student, courses }) => ({
        userId: student.userId,
        chatGroup: {
          offeredCourseId: { in: courses.map((c) => c.offeredCourseId) },
        },
      })),
    },
    data: { status: ChatMemberStatus.DEACTIVE, removedAt: new Date() },
    select: { userId: true, chatGroupId: true },
  });
  return left.map(({ userId, chatGroupId }) => ({
    userId,
    groupId: chatGroupId,
  }));
};

/** Refreshes the chat list of open browsers. Only after the commit. */
export const announceChatChanges = async (changes: IChatChange[]) => {
  const byGroup = new Map<string, string[]>();
  for (const { userId, groupId } of changes) {
    byGroup.set(groupId, [...(byGroup.get(groupId) ?? []), userId]);
  }

  await Promise.all(
    [...byGroup].map(([groupId, userIds]) =>
      emitToUsers(userIds, "chat:unread", { groupId }),
    ),
  );
};
