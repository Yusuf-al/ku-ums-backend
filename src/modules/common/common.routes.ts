import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";
import {
  createAcademicBuildingSchema,
  createClassroomSchema,
  createManyAcademicBuildingSchema,
  createManyClassroomSchema,
  updateAcademicBuildingSchema,
  updateClassroomSchema,
} from "./common.validation";
import { commonController } from "./common.controller";

const commonRoutes = Router();

commonRoutes.get("/classroom/all", commonController.getAllClassrooms);
commonRoutes.get("/academic-building/all", commonController.getAllBuildings);

commonRoutes.post(
  "/classroom/create",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(createClassroomSchema),
  commonController.createClassroom,
);
commonRoutes.post(
  "/classroom/create-many",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(createManyClassroomSchema),
  commonController.createManyClassrooms,
);
commonRoutes.put(
  "/classroom/update/:id",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(updateClassroomSchema),
  commonController.updateClassroom,
);
commonRoutes.post(
  "/academic-building/create",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(createAcademicBuildingSchema),
  commonController.createAcademicBuildingIntoDB,
);
commonRoutes.post(
  "/academic-building/create-many",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(createManyAcademicBuildingSchema),
  commonController.createAcademicBuildingMany,
);
commonRoutes.post(
  "/academic-building/:id",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(updateAcademicBuildingSchema),
  commonController.updateAcademicBuilding,
);

export default commonRoutes;
