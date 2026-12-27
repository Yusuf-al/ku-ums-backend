import { Router } from "express";

import { TermResultController } from "./termResult.controller";
import { auth } from "../../middleware/auth";
import { requireProfileAccess } from "../../middleware/profileAccess";
import { UserRole } from "../../../generated/prisma/client";

const termResultRoutes = Router();

// ADMIN: publish a term once every discipline has submitted its results
termResultRoutes.post(
  "/terms/:termId/publish",
  auth([UserRole.SUPER_ADMIN]),
  TermResultController.publishTermResults,
);

// STUDENT: own results (published only)
termResultRoutes.get(
  "/my/cumulative",
  auth([UserRole.STUDENT]),
  TermResultController.myCumulativeResult,
);

termResultRoutes.get(
  "/my/terms/:termId",
  auth([UserRole.STUDENT]),
  TermResultController.myTermResult,
);

// ADMIN: any student. TEACHER / STAFF: students of their own discipline
termResultRoutes.get(
  "/students/:studentId/cumulative",
  auth([UserRole.SUPER_ADMIN, UserRole.TEACHER, UserRole.STAFF]),
  requireProfileAccess("student", "studentId"),
  TermResultController.getStudentCumulativeResult,
);

termResultRoutes.get(
  "/students/:studentId/terms/:termId",
  auth([UserRole.SUPER_ADMIN, UserRole.TEACHER, UserRole.STAFF]),
  requireProfileAccess("student", "studentId"),
  TermResultController.getStudentTermResult,
);

export default termResultRoutes;
// e.g. router.use("/term-results", termResultRoutes)
