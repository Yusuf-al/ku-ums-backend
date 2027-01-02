import { Router } from "express";
import httpStatus from "http-status";
import { auth } from "../../middleware/auth";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { getAcademicCalendar } from "./calendar.service";

const calendarRoutes = Router();

// Everyone who is logged in. The super admin edits the days at /exam/calendar
calendarRoutes.get(
  "/",
  auth(),
  catchAsync(async (_req, res) => {
    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Academic calendar retrieved successfully",
      data: await getAcademicCalendar(),
    });
  }),
);

export default calendarRoutes;
