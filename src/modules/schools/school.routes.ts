import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { schoolValidators } from "./school.validation";
import { schoolController } from "./school..controller";

const schoolRoutes = Router();

schoolRoutes.post(
  "/create-school",
  validateRequest(schoolValidators.createSchoolValidationSchema),
  schoolController.createSchoolIntoDB,
);

schoolRoutes.get("/all", schoolController.getAllSchoolFromDB);
schoolRoutes.post("/create-schools", schoolController.createManySchoolIntoDB);

export default schoolRoutes;
