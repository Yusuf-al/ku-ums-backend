import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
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
  validateRequest(createClassroomSchema),
  commonController.createClassroom,
);
commonRoutes.post(
  "/classroom/create-many",
  validateRequest(createManyClassroomSchema),
  commonController.createManyClassrooms,
);
commonRoutes.put(
  "/classroom/update/:id",
  validateRequest(updateClassroomSchema),
  commonController.updateClassroom,
);
commonRoutes.post(
  "/academic-building/create",
  validateRequest(createAcademicBuildingSchema),
  commonController.createAcademicBuildingIntoDB,
);
commonRoutes.post(
  "/academic-building/create-many",
  validateRequest(createManyAcademicBuildingSchema),
  commonController.createAcademicBuildingMany,
);
commonRoutes.post(
  "/academic-building/:id",
  validateRequest(updateAcademicBuildingSchema),
  commonController.updateAcademicBuilding,
);

export default commonRoutes;
