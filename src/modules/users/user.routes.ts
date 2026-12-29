import { Router } from "express";
import { validateRequest } from "../../middleware/validateRequest";
import { userValidators } from "./user.validation";
import { userController } from "./user.controller";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../generated/prisma/browser";
import { upload } from "../../lib/multer";

const userRoutes = Router();

userRoutes.post(
  "/create-user",
  auth([UserRole.STAFF, UserRole.SUPER_ADMIN]),
  upload.single("profileImage"),
  validateRequest(userValidators.createUserValidationSchema),
  userController.createUserIntoDB,
);

userRoutes.post(
  "/change-password",
  auth(),
  validateRequest(userValidators.changePasswordValidationSchema),
  userController.changeUserPassword,
);
userRoutes.post("/verify-email", userController.verifyEmailByOTP);
userRoutes.post("/verify-otp", userController.sendVerificationOTP);
userRoutes.get(
  "/user-data",
  auth([
    UserRole.STUDENT,
    UserRole.STAFF,
    UserRole.TEACHER,
    UserRole.SUPER_ADMIN,
  ]),
  userController.getUserData,
);

export default userRoutes;
