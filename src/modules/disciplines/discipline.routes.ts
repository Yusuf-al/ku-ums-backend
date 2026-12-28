import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";
import { DisciplineValidation } from "./discipline.validation";
import { disciplineController } from "./discipline.controller";

const disciplineRoutes = Router();

disciplineRoutes.post(
  "/create-discipline",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(DisciplineValidation.createDisciplineValidationSchema),
  disciplineController.createDisciplineIntoDB,
);

disciplineRoutes.get("/all", disciplineController.getAllDisciplineFromDB);
disciplineRoutes.post(
  "/create-disciplines",
  auth([UserRole.SUPER_ADMIN]),
  disciplineController.createManyDisciplineIntoDB,
);

disciplineRoutes.patch(
  "/update/:id",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(DisciplineValidation.updateDisciplineValidationSchema),
  disciplineController.updateDisciplineIntoDB,
);

disciplineRoutes.patch(
  "/assign-head/:id",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(DisciplineValidation.assignHeadValidationSchema),
  disciplineController.assignHeadIntoDB,
);
disciplineRoutes.delete(
  "/remove-head/:id",
  auth([UserRole.SUPER_ADMIN]),
  disciplineController.removeHeadFromDB,
);

// Public profile page. Keep it below the other GET routes.
disciplineRoutes.get("/:id", disciplineController.getDisciplineProfileFromDB);

export default disciplineRoutes;
