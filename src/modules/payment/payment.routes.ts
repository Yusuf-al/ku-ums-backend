import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client";
import { auth } from "../../middleware/auth";
import { validateRequest } from "../../middleware/validateRequest";
import { paymentController } from "./payment.controller";
import { paymentValidation } from "./payment.validation";

const paymentRoutes = Router();

// Works while the module is off too: this is how the website and the app know
paymentRoutes.get("/config", paymentController.getConfig);

// Money can arrive just after the module was switched off, so these stay reachable.
// They only believe what the gateway itself confirms
paymentRoutes.post("/callback/:event", paymentController.handleCallback);
paymentRoutes.get("/result", paymentController.showResult);
paymentRoutes.post("/ipn", paymentController.handleIpn);

paymentRoutes.use(paymentController.requirePaymentModule);

paymentRoutes.get(
  "/me/current",
  auth([UserRole.STUDENT]),
  paymentController.getMyCurrentPayment,
);

paymentRoutes.get(
  "/me/slips",
  auth([UserRole.STUDENT]),
  paymentController.getMySlips,
);

paymentRoutes.post(
  "/me/pay",
  auth([UserRole.STUDENT]),
  validateRequest(paymentValidation.startPaymentSchema),
  paymentController.startPayment,
);

// The current term. Staff: only their own discipline
paymentRoutes.get(
  "/term",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  paymentController.getTermPayments,
);

export default paymentRoutes;
