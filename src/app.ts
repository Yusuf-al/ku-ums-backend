import { startupStatus } from "./utils/startup";
import express, { Application, Request, Response } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import userRoutes from "./modules/users/user.routes";
import { sendResponse } from "./utils/sendResponse";
import { isAllowedOrigin, rejectForeignOrigin } from "./utils/allowedOrigins";
import { globalErrorHandler } from "./middleware/globalErrorHandler";
import schoolRoutes from "./modules/schools/school.routes";
import disciplineRoutes from "./modules/disciplines/discipline.routes";
import studentRoutes from "./modules/students/student.routes";
import courseRoutes from "./modules/courses/course.routes";
import authRoutes from "./modules/auth/auth.routes";
import termRoutes from "./modules/terms/term.routes";
import teacherRoutes from "./modules/teachers/teacher.routes";
import caRoutes from "./modules/ca/ca.routes";
import commonRoutes from "./modules/common/common.routes";
import classScheduleRoutes from "./modules/classchedule/cs.routes";
import AttendanceRoutes from "./modules/attendence/attendence.routes";
import chatRoutes from "./modules/courseChat/courseChat.routes";
import saRoutes from "./modules/super_admin/sa.routes";
import quizRoute from "./modules/quiz/quiz.route";
import quizAttemptRoute from "./modules/attemptQuiz/quizAttempt.route";
import courseResultRoutes from "./modules/result/result.route";
import termResultRoutes from "./modules/termResult/termResult.routes";
import resultReviewRoutes from "./modules/resultReview/resultReview.routes";
import examScheduleRoutes from "./modules/exam/examSchedule.route";
import profileRoutes from "./modules/profile/profile.routes";
import announcementRoutes from "./modules/announcement/announcement.routes";
import notificationRoutes from "./modules/notification/notification.routes";
import studentReportRoutes from "./modules/studentReport/studentReport.routes";
import busRoutes from "./modules/bus/bus.routes";
import dashboardRoutes from "./modules/dashboard/dashboard.routes";
import calendarRoutes from "./modules/calendar/calendar.routes";
import paymentRoutes from "./modules/payment/payment.routes";

const app: Application = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(
  cors({
    // Only our own website, see CLIENT_URL
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
  }),
);
app.use(rejectForeignOrigin);

app.get("/", async (req: Request, res: Response) => {
  res.json({
    message: "Application is running",
  });
});

// Shows which service failed when the server started
app.get("/health", (req: Request, res: Response) => {
  res.json({ startup: startupStatus });
});

app.use("/api/v1/attendance", AttendanceRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/user", userRoutes);
app.use("/api/v1/school", schoolRoutes);
app.use("/api/v1/discipline", disciplineRoutes);
app.use("/api/v1/student", studentRoutes);
app.use("/api/v1/teacher", teacherRoutes);
app.use("/api/v1/course", courseRoutes);
app.use("/api/v1/academic-term", termRoutes);
app.use("/api/v1/course-assessment", caRoutes);
app.use("/api/v1/class-schedule", classScheduleRoutes);
app.use("/api/v1/common", commonRoutes);
app.use("/api/v1/chat", chatRoutes);
app.use("/api/v1/super-admin", saRoutes);
app.use("/api/v1/quiz", quizRoute);
app.use("/api/v1/quiz-attempt", quizAttemptRoute);
app.use("/api/v1/result", courseResultRoutes);
app.use("/api/v1/term-results", termResultRoutes);
app.use("/api/v1/result-review", resultReviewRoutes);
app.use("/api/v1/exam", examScheduleRoutes);
app.use("/api/v1/profile", profileRoutes);
app.use("/api/v1/announcement", announcementRoutes);
app.use("/api/v1/notification", notificationRoutes);
app.use("/api/v1/student-report", studentReportRoutes);
app.use("/api/v1/bus", busRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/payment", paymentRoutes);
app.use("/api/v1/calendar", calendarRoutes);

app.use((req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: 404,
    success: false,
    message: "Route not found",
    path: req.originalUrl,
  });
});

app.use(globalErrorHandler);

export default app;
