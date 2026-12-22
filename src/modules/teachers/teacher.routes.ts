import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";

import {
  createCourseAssessmentSchema,
  createTeacherValidationSchema,
} from "./teacher.validation";
import { TeacherController } from "./teacher.controller";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";

const teacherRoutes = Router();

teacherRoutes.post(
  "/create-teacher",
  validateRequest(createTeacherValidationSchema),
  TeacherController.createTeacherIntoDB,
);
teacherRoutes.get("/all", TeacherController.allTeachersFromDB);
teacherRoutes.get(
  "/assigned-courses",
  auth([UserRole.TEACHER]),
  TeacherController.teacherAssignedCourses,
);

teacherRoutes.get(
  "/my-profile",
  auth([UserRole.TEACHER]),
  TeacherController.teacherSelfProfile,
);

teacherRoutes.post(
  "/create-ca/:id",
  auth([UserRole.TEACHER]),
  validateRequest(createCourseAssessmentSchema),
  TeacherController.newCourseAssesment,
);

teacherRoutes.get(
  "/assigned-course/:id",
  auth([UserRole.TEACHER]),
  TeacherController.assignedCourseData,
);

teacherRoutes.get(
  "/assigned-students",
  auth([UserRole.TEACHER]),
  TeacherController.getTeacherAssignedStudents,
);

teacherRoutes.get("/:id", TeacherController.teacherProfile);

export default teacherRoutes;
