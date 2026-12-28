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

schoolRoutes.patch(
  "/assign-dean/:id",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(schoolValidators.assignDeanValidationSchema),
  schoolController.assignDeanIntoDB,
);
schoolRoutes.delete(
  "/remove-dean/:id",
  auth([UserRole.SUPER_ADMIN]),
  schoolController.removeDeanFromDB,
);

// Public profile page. Keep it below the other GET routes.
schoolRoutes.get("/:id", schoolController.getSchoolProfileFromDB);

export default schoolRoutes;
