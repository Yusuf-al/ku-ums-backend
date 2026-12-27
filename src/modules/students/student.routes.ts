import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { studentValidator } from "./student.validation";
import { StudentController } from "./student.controller";
import { auth } from "../../middleware/auth";
import { requireProfileAccess } from "../../middleware/profileAccess";
import { UserRole } from "../../../generated/prisma/client";

const studentRoutes = Router();

studentRoutes.post(
  "/create-student",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(studentValidator.createStudentProfileValidationSchema),
  StudentController.createStudentIntoDB,
);
studentRoutes.get(
  "/all",
  auth([UserRole.STAFF, UserRole.TEACHER, UserRole.SUPER_ADMIN]),
  StudentController.allStudentsFromDB,
);

studentRoutes.get(
  "/my-assessments",
  auth([UserRole.STUDENT]),
  StudentController.studentAssessments,
);

studentRoutes.get(
  "/my-profile",
  auth([UserRole.STUDENT]),
  StudentController.studentSelfProfile,
);

studentRoutes.get(
  "/:id",
  auth([UserRole.STAFF, UserRole.TEACHER, UserRole.SUPER_ADMIN]),
  requireProfileAccess("student"),
  StudentController.studentProfile,
);

// studentRoutes.get(
//   "/my-assessments",
//   auth([UserRole.STUDENT]),
//   StudentController.studentAssessments,
// );

export default studentRoutes;
