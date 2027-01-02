import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import {
  bulkClassScheduleSchema,
  cancelClassSchema,
  createClassScheduleSchema,
  createMultipleClassScheduleSchema,
  draftClassScheduleSchema,
  moveClassSchema,
  updateClassScheduleSchema,
} from "./cs.validation";
import { classScheduleController } from "./cs.controller";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";

const classScheduleRoutes = Router();

classScheduleRoutes.post(
  "/create-schedule",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(createClassScheduleSchema),
  classScheduleController.createNewClassSchedule,
);

classScheduleRoutes.post(
  "/create-schedule/multiple",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(createMultipleClassScheduleSchema),
  classScheduleController.createMultipleClassSchedules,
);

// Only calculates a schedule, it saves nothing
classScheduleRoutes.post(
  "/draft",
  auth([UserRole.STAFF]),
  validateRequest(draftClassScheduleSchema),
  classScheduleController.draftClassSchedule,
);

classScheduleRoutes.post(
  "/create-schedule/bulk",
  auth([UserRole.STAFF]),
  validateRequest(bulkClassScheduleSchema),
  classScheduleController.createBulkClassSchedules,
);

classScheduleRoutes.get(
  "/all",
  classScheduleController.allCoursesClassSchedule,
);

classScheduleRoutes.get(
  "/student/my-class-schedule",
  auth([UserRole.STUDENT]),
  classScheduleController.studentCoursesClassSchedule,
);

classScheduleRoutes.get(
  "/teacher/my-class-schedule",
  auth([UserRole.TEACHER]),
  classScheduleController.teacherClassSchedule,
);

classScheduleRoutes.get(
  "/:id",
  auth([UserRole.TEACHER]),
  classScheduleController.ClassScheduleById,
);

classScheduleRoutes.patch(
  "/update/:classScheduleId",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(updateClassScheduleSchema),
  classScheduleController.updateClassSchedule,
);

classScheduleRoutes.delete(
  "/delete/:classScheduleId",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  classScheduleController.deleteClassSchedule,
);

// One class on one date, by a teacher of the course

classScheduleRoutes.get(
  "/:classScheduleId/dates/:date/free-times",
  auth([UserRole.TEACHER]),
  classScheduleController.freeTimesForClass,
);

classScheduleRoutes.post(
  "/:classScheduleId/dates/:date/cancel",
  auth([UserRole.TEACHER]),
  validateRequest(cancelClassSchema),
  classScheduleController.cancelClass,
);

classScheduleRoutes.post(
  "/:classScheduleId/dates/:date/move",
  auth([UserRole.TEACHER]),
  validateRequest(moveClassSchema),
  classScheduleController.moveClass,
);

classScheduleRoutes.post(
  "/:classScheduleId/dates/:date/restore",
  auth([UserRole.TEACHER]),
  classScheduleController.restoreClass,
);

export default classScheduleRoutes;
