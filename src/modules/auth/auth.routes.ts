import { Router } from "express";
import { authController } from "./auth.controller";

const authRoutes = Router();

authRoutes.post("/login", authController.loginUser);
authRoutes.post("/logout", authController.logoutUser);
authRoutes.post("/forget-password", authController.forgetPassword);
authRoutes.post("/reset-password", authController.resetPassword);
authRoutes.post("/refresh-token", authController.refreshToken);
authRoutes.post("/resend-otp", authController.resendOtp);

export default authRoutes;
