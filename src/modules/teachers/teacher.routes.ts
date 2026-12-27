import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";

import {
  createCourseAssessmentSchema,
  createTeacherValidationSchema,
} from "./teacher.validation";
import { TeacherController } from "./teacher.controller";
import { auth } from "../../middleware/auth";
import { requireProfileAccess } from "../../middleware/profileAccess";
import { UserRole } from "../../../generated/prisma/client";

const teacherRoutes = Router();

teacherRoutes.post(
  "/create-teacher",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(createTeacherValidationSchema),
  TeacherController.createTeacherIntoDB,
);
teacherRoutes.get(
  "/all",
  auth([UserRole.STAFF, UserRole.TEACHER, UserRole.SUPER_ADMIN]),
  TeacherController.allTeachersFromDB,
);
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

teacherRoutes.get(
  "/:id",
  auth([UserRole.STAFF, UserRole.TEACHER, UserRole.SUPER_ADMIN]),
  requireProfileAccess("teacher"),
  TeacherController.teacherProfile,
);

export default teacherRoutes;
