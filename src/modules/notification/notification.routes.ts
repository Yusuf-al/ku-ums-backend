import { Router } from "express";
import { auth } from "../../middleware/auth";
import { notificationController } from "./notification.controller";

const notificationRoutes = Router();

// Every role, and only ever the logged-in user's own notifications

notificationRoutes.get(
  "/",
  auth(),
  notificationController.getMyNotificationsFromDB,
);

// Small and cheap: every open page asks for it regularly
notificationRoutes.get(
  "/unread-count",
  auth(),
  notificationController.getUnreadCountFromDB,
);

// Keep it above "/:id/read"
notificationRoutes.patch(
  "/read-all",
  auth(),
  notificationController.markAllAsReadIntoDB,
);

notificationRoutes.patch(
  "/:id/read",
  auth(),
  notificationController.markAsReadIntoDB,
);

export default notificationRoutes;
