import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import { emitToUsers } from "../../socket/socket.emitter";
import { INotificationQuery } from "./notification.interface";
import { ISaveDevice } from "./notification.validation";

// `userId` is always the logged-in user, never something from the request

const getUnreadCount = async (userId: string) => ({
  unreadCount: await prisma.notification.count({
    where: { userId, isRead: false },
  }),
});

const getMyNotifications = async (
  userId: string,
  query: INotificationQuery,
) => {
  const { page, limit, skip } = calculatePagination(query);
  const [data, total, { unreadCount }] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip,
      take: limit,
      omit: { userId: true, pushedAt: true },
    }),
    prisma.notification.count({ where: { userId } }),
    getUnreadCount(userId),
  ]);

  return {
    data,
    unreadCount,
    meta: buildPaginationMeta(total, { page, limit }),
  };
};

const markAsRead = async (userId: string, id: string) => {
  // The same answer for "does not exist" and "not yours"
  const { count } = await prisma.notification.updateMany({
    where: { id, userId },
    data: { isRead: true },
  });
  if (!count) throw AppError.notFound("Notification not found");

  await emitToUsers([userId], "notification:changed"); // the user's other tabs
  return { id, isRead: true };
};

const markAllAsRead = async (userId: string) => {
  const { count } = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });

  await emitToUsers([userId], "notification:changed");
  return { updatedCount: count };
};

/** The app calls this after signing in, and whenever its sound settings change */
const saveDevice = async (
  userId: string,
  { token, ...settings }: ISaveDevice,
) => {
  const { tokenVersion } = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { tokenVersion: true },
  });
  const data = { ...settings, userId, tokenVersion };
  await prisma.pushDevice.upsert({
    where: { token },
    create: { token, ...data },
    update: data,
  });
  return settings;
};

const removeDevice = async (userId: string, token: string) => {
  await prisma.pushDevice.deleteMany({ where: { token, userId } });
  return null;
};

export const notificationServices = {
  saveDevice,
  removeDevice,
  getUnreadCount,
  getMyNotifications,
  markAsRead,
  markAllAsRead,
};
