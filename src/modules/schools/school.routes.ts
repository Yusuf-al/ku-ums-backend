import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";
import { schoolValidators } from "./school.validation";
import { schoolController } from "./school..controller";

const schoolRoutes = Router();

schoolRoutes.post(
  "/create-school",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(schoolValidators.createSchoolValidationSchema),
  schoolController.createSchoolIntoDB,
);

schoolRoutes.get("/all", schoolController.getAllSchoolFromDB);
schoolRoutes.post(
  "/create-schools",
  auth([UserRole.SUPER_ADMIN]),
  schoolController.createManySchoolIntoDB,
);

schoolRoutes.patch(
  "/update/:id",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(schoolValidators.updateSchoolValidationSchema),
  schoolController.updateSchoolIntoDB,
);

export default schoolRoutes;
