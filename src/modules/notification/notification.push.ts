import { NotificationType, Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../lib/prisma";

// Alerts on the phone, through Expo's free push service. It passes them on to
// Google (Android) and Apple. Nothing in here ever throws: a phone that cannot be
// reached must not fail the work that it tells about.

const EXPO_URL = "https://exp.host/--/api/v2/push/send";
/** Expo takes at most 100 messages in one request */
const BATCH = 100;
const PARALLEL = 6;
const TIMEOUT_MS = 8_000;
/** Older ones are not sent any more, e.g. those from before push existed */
const MAX_AGE_MS = 10 * 60_000;

/** What a user can switch off in the app. Keep in step with the app's settings */
export const PUSH_KINDS = [
  "MESSAGES",
  "ANNOUNCEMENTS",
  "RESULTS",
  "EXAMS",
  "REGISTRATION",
  "CLASSES",
  "ASSESSMENTS",
] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

/** Files of the app: assets/sounds/<name>.wav */
export const PUSH_TONES = ["chime", "bell", "pop", "marimba", "knock"] as const;

const KIND_OF_TYPE: Record<NotificationType, PushKind> = {
  ANNOUNCEMENT_APPROVAL_NEEDED: "ANNOUNCEMENTS",
  ANNOUNCEMENT_APPROVED: "ANNOUNCEMENTS",
  ANNOUNCEMENT_REJECTED: "ANNOUNCEMENTS",
  ANNOUNCEMENT_PUBLISHED: "ANNOUNCEMENTS",
  RESULTS_FINALIZED: "RESULTS",
  RESULTS_SUBMITTED: "RESULTS",
  RESULTS_PUBLISHED: "RESULTS",
  ASSESSMENT_CREATED: "ASSESSMENTS",
  ASSESSMENT_UPDATED: "ASSESSMENTS",
  STUDENT_ALERT: "ASSESSMENTS",
  EXAM_ROUTINE_PUBLISHED: "EXAMS",
  EXAM_ROUTINE_CHANGED: "EXAMS",
  REGISTRATION_OPENED: "REGISTRATION",
  REGISTRATION_APPROVED: "REGISTRATION",
  REGISTRATION_REJECTED: "REGISTRATION",
  CLASS_CANCELLED: "CLASSES",
  CLASS_MOVED: "CLASSES",
  CLASS_RESTORED: "CLASSES",
};

interface IPush {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  sound: string | null;
  channelId: string;
  priority: "high";
}

interface IDevice {
  token: string;
  messageTone: string | null;
  alertTone: string | null;
  vibrate: boolean;
}

/**
 * On Android the sound belongs to the channel, and the app makes one channel for
 * each choice. The name must be the same as channelId() in the app.
 */
const soundOf = (device: IDevice, kind: "message" | "alert") => {
  const tone = kind === "message" ? device.messageTone : device.alertTone;
  return {
    sound: tone ? `${tone}.wav` : null,
    channelId: `${kind}-${tone ?? "none"}-${device.vibrate ? "vibrate" : "still"}`,
  };
};

const sendBatch = async (batch: IPush[]) => {
  const response = await fetch(EXPO_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      // Only needed when "enhanced push security" is switched on at expo.dev
      ...(process.env.EXPO_ACCESS_TOKEN && {
        Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}`,
      }),
    },
    body: JSON.stringify(batch),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Expo answered ${response.status}: ${await response.text()}`);
  }

  const { data: tickets = [] } = (await response.json()) as {
    data?: {
      status: string;
      message?: string;
      details?: { error?: string };
    }[];
  };

  // The app was removed from that phone
  const gone = batch
    .filter((_, i) => tickets[i]?.details?.error === "DeviceNotRegistered")
    .map((push) => push.to);
  if (gone.length) {
    await prisma.pushDevice.deleteMany({ where: { token: { in: gone } } });
  }

  const failed = tickets.find(
    (ticket) =>
      ticket.status === "error" &&
      ticket.details?.error !== "DeviceNotRegistered",
  );
  if (failed) console.error("Push was refused:", failed.message);
};

const send = async (pushes: IPush[]) => {
  const batches: IPush[][] = [];
  for (let i = 0; i < pushes.length; i += BATCH) {
    batches.push(pushes.slice(i, i + BATCH));
  }

  const worker = async () => {
    for (let batch = batches.shift(); batch; batch = batches.shift()) {
      try {
        await sendBatch(batch);
      } catch (error) {
        console.error("Push could not be sent:", error);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
};

/** Only phones that are still signed in, see PushDevice.tokenVersion */
const SIGNED_IN = Prisma.sql`
  d."tokenVersion" = u."tokenVersion" AND u."status" = 'ACTIVE'`;

/**
 * Sends the new notifications of these users to their phones. Each one is claimed
 * first, so that two requests at the same moment do not send it twice.
 */
export const pushNotifications = async (userIds: string[]) => {
  if (!userIds.length) return;

  try {
    const now = new Date();
    const rows = await prisma.$queryRaw<
      (IDevice & {
        id: string;
        type: NotificationType;
        title: string;
        message: string;
        link: string;
        mutedKinds: string[];
      })[]
    >`
      WITH claimed AS (
        UPDATE "notifications" SET "pushedAt" = ${now}
        WHERE "userId" = ANY(${userIds}) AND "pushedAt" IS NULL
          AND "isRead" = false
          AND "createdAt" > ${new Date(now.getTime() - MAX_AGE_MS)}
          AND "userId" IN (SELECT "userId" FROM "push_devices")
        RETURNING "id", "userId", "type", "title", "message", "link"
      )
      SELECT c."id", c."type", c."title", c."message", c."link",
        d."token", d."messageTone", d."alertTone", d."vibrate", d."mutedKinds"
      FROM claimed c
      JOIN "users" u ON u."id" = c."userId"
      JOIN "push_devices" d ON d."userId" = c."userId"
      WHERE ${SIGNED_IN}`;

    await send(
      rows
        .filter((row) => !row.mutedKinds.includes(KIND_OF_TYPE[row.type]))
        .map((row) => ({
          to: row.token,
          title: row.title,
          body: row.message,
          data: { kind: "alert", id: row.id, type: row.type, link: row.link },
          priority: "high" as const,
          ...soundOf(row, "alert"),
        })),
    );
  } catch (error) {
    console.error("Push notifications failed:", error);
  }
};

interface IChatPush {
  content: string | null;
  type: string;
  fileName?: string | null;
  sender: { user: { id: string; name: string } };
}

const previewOf = ({ content, type, fileName }: IChatPush) => {
  const text =
    content?.trim() ||
    (type === "IMAGE" ? "Sent a photo" : `Sent a file: ${fileName ?? "file"}`);
  return [...text].length > 180 ? `${[...text].slice(0, 179).join("")}…` : text;
};

/** A new chat message, to everyone in the group who did not mute it */
export const pushChatMessage = async (groupId: string, message: IChatPush) => {
  try {
    const devices = await prisma.$queryRaw<
      (IDevice & { offeredCourseId: string; courseCode: string })[]
    >`
      SELECT d."token", d."messageTone", d."alertTone", d."vibrate",
        g."offeredCourseId", c."courseCode"
      FROM "chat_group_members" m
      JOIN "chat_groups" g ON g."id" = m."chatGroupId"
      JOIN "offered_courses" o ON o."id" = g."offeredCourseId"
      JOIN "courses" c ON c."id" = o."courseId"
      JOIN "users" u ON u."id" = m."userId"
      JOIN "push_devices" d ON d."userId" = m."userId"
      WHERE m."chatGroupId" = ${groupId} AND m."status" = 'ACTIVE'
        AND m."userId" <> ${message.sender.user.id}
        AND (m."mutedUntil" IS NULL OR m."mutedUntil" < ${new Date()})
        AND NOT ('MESSAGES' = ANY(d."mutedKinds"))
        AND ${SIGNED_IN}`;

    await send(
      devices.map((device) => ({
        to: device.token,
        title: `${device.courseCode} · ${message.sender.user.name}`,
        body: previewOf(message),
        data: {
          kind: "message",
          groupId,
          offeredCourseId: device.offeredCourseId,
        },
        priority: "high" as const,
        ...soundOf(device, "message"),
      })),
    );
  } catch (error) {
    console.error("Chat push failed:", error);
  }
};
