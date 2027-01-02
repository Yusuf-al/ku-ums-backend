import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";

import { examScheduleController } from "./examSchedule.controller";
import {
  createExamScheduleSchema,
  generateExamRoutineSchema,
  upsertCalendarDaysSchema,
} from "./examSchedule.validation";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";

const examScheduleRoutes = Router();

examScheduleRoutes.get(
  "/my-routine",
  auth([UserRole.STUDENT]),
  examScheduleController.getMyExamRoutineFromDB,
);

examScheduleRoutes.get(
  "/options",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.getScheduleOptionsFromDB,
);

examScheduleRoutes.get(
  "/sessions",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.getExamSessionsFromDB,
);

examScheduleRoutes.post(
  "/sessions",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(createExamScheduleSchema),
  examScheduleController.createExamScheduleIntoDB,
);

examScheduleRoutes.post(
  "/generate",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(generateExamRoutineSchema),
  examScheduleController.generateExamRoutineIntoDB,
);

examScheduleRoutes.post(
  "/publish",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.publishExamRoutineIntoDB,
);

examScheduleRoutes.delete(
  "/drafts",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.discardExamDraftsFromDB,
);

examScheduleRoutes.patch(
  "/sessions/:examSessionId/publish",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.publishExamSessionIntoDB,
);

examScheduleRoutes.patch(
  "/sessions/:examSessionId/unpublish",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.unpublishExamSessionIntoDB,
);

examScheduleRoutes.delete(
  "/sessions/:examSessionId",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.deleteExamSessionFromDB,
);

examScheduleRoutes.get(
  "/calendar",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.getExamCalendarFromDB,
);

examScheduleRoutes.put(
  "/calendar",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(upsertCalendarDaysSchema),
  examScheduleController.upsertExamCalendarIntoDB,
);

examScheduleRoutes.delete(
  "/calendar/:date",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.deleteExamCalendarDayFromDB,
);

export default examScheduleRoutes;
