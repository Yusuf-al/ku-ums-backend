import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { DisciplineValidation } from "./discipline.validation";
import { disciplineController } from "./discipline.controller";

const disciplineRoutes = Router();

disciplineRoutes.post(
  "/create-discipline",
  validateRequest(DisciplineValidation.createDisciplineValidationSchema),
  disciplineController.createDisciplineIntoDB,
);

disciplineRoutes.get("/all", disciplineController.getAllDisciplineFromDB);
disciplineRoutes.post(
  "/create-disciplines",
  disciplineController.createManyDisciplineIntoDB,
);

export default disciplineRoutes;
