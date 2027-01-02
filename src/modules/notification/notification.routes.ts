import { Router } from "express";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { notificationController } from "./notification.controller";
import { removeDeviceSchema, saveDeviceSchema } from "./notification.validation";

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

// The phone that this user is signed in on, for push alerts
notificationRoutes.put(
  "/device",
  auth(),
  validateRequest(saveDeviceSchema),
  notificationController.saveDeviceIntoDB,
);

notificationRoutes.delete(
  "/device",
  auth(),
  validateRequest(removeDeviceSchema),
  notificationController.removeDeviceFromDB,
);

export default notificationRoutes;
