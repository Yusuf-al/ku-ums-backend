import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";

import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/browser";
import { superAdminController } from "./sa.controller";
import { staffSchema } from "./sa.validation";

const saRoutes = Router();

saRoutes.post(
  "/staff/create-staff",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(staffSchema),
  superAdminController.createStaffIntoDB,
);

// userRoutes.post("/change-password", userController.changeUserPassword);
// userRoutes.get(
//   "/user-data",
//   auth([UserRole.STUDENT, UserRole.STAFF, UserRole.TEACHER]),
//   userController.getUserData,
// );

export default saRoutes;
