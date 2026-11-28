import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { createTermSchema, updateTermSchema } from "./term.validation";
import { termController } from "./term.controller";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/client";

const termRoutes = Router();

// Create term registration
termRoutes.post(
  "/term-registration",
  auth([UserRole.STUDENT]),
  termController.newTermRegistration,
);

// Get all term registrations
termRoutes.get(
  "/term-registration/all",
  termController.getAllATermRegistrations,
);

termRoutes.patch(
  "/term-registration/status/all",
  // validateRequest(StudentRegistrationStatusUpdateValidation),
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  termController.updateMultipleRegistrationStatus,
);

// Update registration status
termRoutes.patch(
  "/term-registration/status/:id",
  // validateRequest(StudentRegistrationStatusUpdateValidation),
  termController.updateRegistrationStatus,
);

// Get registered courses of logged-in student
termRoutes.get(
  "/registered-courses",
  auth([UserRole.STUDENT]),
  termController.getStudentRegisteredCourseFromDB,
);

// Get all academic terms
termRoutes.get(
  "/all",
  auth([
    UserRole.STAFF,
    UserRole.STUDENT,
    UserRole.TEACHER,
    UserRole.SUPER_ADMIN,
  ]),
  termController.getAllAcademicTermFromDB,
);

// Create academic term
termRoutes.post(
  "/create-term",
  validateRequest(createTermSchema),
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  termController.createNewAcademicTermIntoDB,
);

// Update academic term
termRoutes.patch(
  "/update/:id",
  validateRequest(updateTermSchema),
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  termController.updateAcademicTermIntoDB,
);

// Get academic term by ID (dynamic route, must stay LAST)
termRoutes.get(
  "/:id",
  auth([
    UserRole.STAFF,
    UserRole.STUDENT,
    UserRole.TEACHER,
    UserRole.SUPER_ADMIN,
  ]),
  termController.getAcademicTermFromDB,
);

export default termRoutes;
