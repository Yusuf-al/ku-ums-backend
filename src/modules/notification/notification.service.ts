import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import { announceNotifications } from "./notification.events";
import { INotificationQuery } from "./notification.interface";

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
      omit: { userId: true },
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

  announceNotifications([userId]); // the user's other tabs
  return { id, isRead: true };
};

const markAllAsRead = async (userId: string) => {
  const { count } = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });

  announceNotifications([userId]);
  return { updatedCount: count };
};

export const notificationServices = {
  getUnreadCount,
  getMyNotifications,
  markAsRead,
  markAllAsRead,
};
