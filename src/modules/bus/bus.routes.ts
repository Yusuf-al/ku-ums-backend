import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { busAuth } from "./bus.auth";
import { busController } from "./bus.controller";
import { busValidations } from "./bus.validation";

const busRoutes = Router();

// ---------- bus staff: their own sign-in, not a user ----------
// Keep these above "/:id"

busRoutes.post(
  "/auth/login",
  validateRequest(busValidations.busLoginValidationSchema),
  busController.loginBus,
);

// The app asks when it opens, so a revoked or reset phone finds out at once
busRoutes.get("/auth/me", busAuth(), busController.getMeFromDB);

busRoutes.post("/tracking/start", busAuth(), busController.startTrackingIntoDB);
busRoutes.post("/tracking/stop", busAuth(), busController.stopTrackingIntoDB);
busRoutes.post(
  "/location",
  busAuth(),
  validateRequest(busValidations.locationValidationSchema),
  busController.updateLocationIntoDB,
);

// ---------- students and teachers: see where the buses are ----------

busRoutes.get(
  "/live",
  auth([UserRole.STUDENT, UserRole.TEACHER]),
  busController.getTrackableBusesFromDB,
);
busRoutes.get(
  "/live/:id",
  auth([UserRole.STUDENT, UserRole.TEACHER]),
  busController.getTrackableBusFromDB,
);

// ---------- SUPER_ADMIN: manage the buses and their phones ----------

busRoutes.post(
  "/",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(busValidations.createBusValidationSchema),
  busController.createBusIntoDB,
);
busRoutes.get("/", auth([UserRole.SUPER_ADMIN]), busController.getBusesFromDB);
busRoutes.get("/:id", auth([UserRole.SUPER_ADMIN]), busController.getBusByIdFromDB);
busRoutes.patch(
  "/:id",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(busValidations.updateBusValidationSchema),
  busController.updateBusIntoDB,
);
busRoutes.patch(
  "/:id/active",
  auth([UserRole.SUPER_ADMIN]),
  validateRequest(busValidations.setActiveValidationSchema),
  busController.setBusActiveIntoDB,
);
busRoutes.post(
  "/:id/device/approve",
  auth([UserRole.SUPER_ADMIN]),
  busController.approveDeviceIntoDB,
);
busRoutes.post(
  "/:id/device/revoke",
  auth([UserRole.SUPER_ADMIN]),
  busController.revokeDeviceIntoDB,
);
busRoutes.post(
  "/:id/device/reset",
  auth([UserRole.SUPER_ADMIN]),
  busController.resetDeviceIntoDB,
);

export default busRoutes;
