import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { requireProfileAccess } from "../../middleware/profileAccess";
import { profileController } from "./profile.controller";
import { profileValidation } from "./profile.validation";

const profileRoutes = Router();

// Every role: own profile
profileRoutes.get("/me", auth(), profileController.myProfile);

// ---------- Change requests ----------

// STUDENT / TEACHER: ask discipline staff for a change
profileRoutes.post(
  "/change-requests",
  auth([UserRole.STUDENT, UserRole.TEACHER]),
  profileValidation.createChangeRequest,
  profileController.createRequest,
);

profileRoutes.get(
  "/change-requests/my",
  auth([UserRole.STUDENT, UserRole.TEACHER]),
  profileController.myRequests,
);

profileRoutes.patch(
  "/change-requests/:requestId/cancel",
  auth([UserRole.STUDENT, UserRole.TEACHER]),
  profileController.cancelRequest,
);

// STAFF: requests of the own discipline
profileRoutes.get(
  "/change-requests",
  auth([UserRole.STAFF]),
  profileController.disciplineRequests,
);

profileRoutes.patch(
  "/change-requests/:requestId/approve",
  auth([UserRole.STAFF]),
  profileValidation.approve,
  profileController.approveRequest,
);

profileRoutes.patch(
  "/change-requests/:requestId/reject",
  auth([UserRole.STAFF]),
  profileValidation.reject,
  profileController.rejectRequest,
);

// ---------- Profiles ----------

// SUPER_ADMIN, or teachers and staff of the same discipline
profileRoutes.get(
  "/students/:id",
  auth([UserRole.SUPER_ADMIN, UserRole.TEACHER, UserRole.STAFF]),
  requireProfileAccess("student"),
  profileController.studentProfile,
);

profileRoutes.get(
  "/teachers/:id",
  auth([UserRole.SUPER_ADMIN, UserRole.TEACHER, UserRole.STAFF]),
  requireProfileAccess("teacher"),
  profileController.teacherProfile,
);

// STAFF of the same discipline, once per approved change request
profileRoutes.patch(
  "/students/:id",
  auth([UserRole.STAFF]),
  requireProfileAccess("student"),
  profileValidation.applyToStudent,
  profileController.applyToStudent,
);

profileRoutes.patch(
  "/teachers/:id",
  auth([UserRole.STAFF]),
  requireProfileAccess("teacher"),
  profileValidation.applyToTeacher,
  profileController.applyToTeacher,
);

// SUPER_ADMIN, or the staff member
profileRoutes.get(
  "/staff",
  auth([UserRole.SUPER_ADMIN]),
  profileController.allStaff,
);

profileRoutes.get(
  "/staff/:id",
  auth([UserRole.SUPER_ADMIN, UserRole.STAFF]),
  requireProfileAccess("staff"),
  profileController.staffProfile,
);

profileRoutes.patch(
  "/staff/:id",
  auth([UserRole.SUPER_ADMIN, UserRole.STAFF]),
  requireProfileAccess("staff"),
  profileValidation.updateStaff,
  profileController.updateStaff,
);

export default profileRoutes;
