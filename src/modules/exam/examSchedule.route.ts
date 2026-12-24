import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { examScheduleController } from "./examSchedule.controller";
import { createExamScheduleSchema } from "./examSchedule.validation";

const examScheduleRoutes = Router();
examScheduleRoutes.post(
  "/",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(createExamScheduleSchema),
  examScheduleController.createExamSchedule,
);
examScheduleRoutes.patch(
  "/:examSessionId/publish",
  auth([UserRole.SUPER_ADMIN]),
  examScheduleController.publishExamSchedule,
);
examScheduleRoutes.get(
  "/my-routine",
  auth([UserRole.STUDENT]),
  examScheduleController.getMyExamRoutine,
);
export default examScheduleRoutes;
