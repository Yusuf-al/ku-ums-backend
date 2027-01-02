import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { courseValidation } from "./course.validation";
import { courseController } from "./course.controller";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";

const courseRoutes = Router();

courseRoutes.post(
  "/create-course",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(courseValidation.createCourseValidationSchema),
  courseController.createCourseIntoDB,
);
courseRoutes.post(
  "/create-courses",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  courseController.createManyCourseIntoDB,
);
courseRoutes.get(
  "/all",
  validateRequest(courseValidation.getCoursesQuerySchema),
  courseController.getAllCoursesFromDB,
);
courseRoutes.get("/offer-courses/all", courseController.getOfferCourses);
courseRoutes.patch(
  "/update-status",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  courseController.updateCourseStatusIntoDB,
);
courseRoutes.post(
  "/offer-course",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  courseController.offerCourseForNewTerm,
);
courseRoutes.patch(
  "/offer-courses/status/all",
  validateRequest(courseValidation.updateMultipleOfferedCourseStatusSchema),
  auth([UserRole.STAFF]),
  courseController.updateMultipleOfferedCourseStatus,
);

courseRoutes.post(
  "/offer-multiple",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(courseValidation.offerMultipleCoursesSchema),
  courseController.offerMultipleCoursesforNewTerm,
);
// Has the students' email addresses and phone numbers
courseRoutes.get(
  "/offered-course/:id",
  auth([UserRole.TEACHER, UserRole.STAFF, UserRole.SUPER_ADMIN]),
  courseController.getSignleOfferCourse,
);
courseRoutes.patch(
  "/offered-course/:id",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  validateRequest(courseValidation.updateOfferedCourseSchema),
  courseController.updateOfferedCourse,
);
courseRoutes.delete(
  "/offered-course/:id",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  courseController.cancelOfferedCourse,
);
courseRoutes.post(
  "/assign-teacher/:id",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  courseController.assignCourseTeacher,
);
courseRoutes.delete(
  "/remove-teacher/:id",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  courseController.removeCourseTeacher,
);

export default courseRoutes;
