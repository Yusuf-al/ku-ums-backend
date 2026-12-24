import { Router } from "express";

import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { examScheduleController } from "./examSchedule.controller";
import {
  createExamScheduleSchema,
  generateExamRoutineSchema,
  upsertCalendarDaysSchema,
} from "./examSchedule.validation";

const examScheduleRoutes = Router();

const superAdmin = auth([UserRole.SUPER_ADMIN]);

// Student
examScheduleRoutes.get(
  "/my-routine",
  auth([UserRole.STUDENT]),
  examScheduleController.getMyExamRoutine,
);

// Super admin
examScheduleRoutes.get(
  "/options",
  superAdmin,
  examScheduleController.getScheduleOptions,
);
examScheduleRoutes.get(
  "/sessions",
  superAdmin,
  examScheduleController.getExamSessions,
);
examScheduleRoutes.post(
  "/sessions",
  superAdmin,
  validateRequest(createExamScheduleSchema),
  examScheduleController.createExamSchedule,
);
examScheduleRoutes.post(
  "/generate",
  superAdmin,
  validateRequest(generateExamRoutineSchema),
  examScheduleController.generateExamRoutine,
);
examScheduleRoutes.post(
  "/publish",
  superAdmin,
  examScheduleController.publishRoutine,
);
examScheduleRoutes.delete(
  "/drafts",
  superAdmin,
  examScheduleController.discardDrafts,
);
examScheduleRoutes.patch(
  "/sessions/:examSessionId/publish",
  superAdmin,
  examScheduleController.publishExamSchedule,
);
examScheduleRoutes.patch(
  "/sessions/:examSessionId/unpublish",
  superAdmin,
  examScheduleController.unpublishExamSchedule,
);
examScheduleRoutes.delete(
  "/sessions/:examSessionId",
  superAdmin,
  examScheduleController.deleteExamSchedule,
);
examScheduleRoutes.get(
  "/calendar",
  superAdmin,
  examScheduleController.getCalendarDays,
);
examScheduleRoutes.put(
  "/calendar",
  superAdmin,
  validateRequest(upsertCalendarDaysSchema),
  examScheduleController.upsertCalendarDays,
);

export default examScheduleRoutes;
