import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { dashboardController } from "./dashboard.controller";

const dashboardRoutes = Router();

// Only totals, never a student's own data

// STAFF: their own discipline, never one from the request
dashboardRoutes.get(
  "/staff",
  auth([UserRole.STAFF]),
  dashboardController.getStaffDashboard,
);

dashboardRoutes.get(
  "/super-admin",
  auth([UserRole.SUPER_ADMIN]),
  dashboardController.getSuperAdminDashboard,
);

export default dashboardRoutes;
