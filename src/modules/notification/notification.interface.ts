import { NotificationType } from "../../../generated/prisma/client";

export interface INotificationContent {
  type: NotificationType;
  title: string;
  message: string;
  /** The page inside the recipient's own portal, starting with a slash */
  link: string;
  entityId: string;
}

export interface INotificationQuery {
  page?: number;
  limit?: number;
}
