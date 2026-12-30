import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { courseService } from "./course.service";
import { offeredCourseCorrection } from "./offeredCourse.correction";
import { IAssignTeachersPayload, ICourse } from "./course.interface";
import { sendResponse } from "../../utils/sendResponse";
import { scopeOf } from "../../utils/disciplineScope";
import httpStatus from "http-status";
import { CourseStatus } from "../../../generated/prisma/client";
import { courseValidation, IGetCoursesQuery } from "./course.validation";

const createCourseIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await courseService.createCourse(req.body as ICourse);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Discipline created successfully",
      data: result,
    });
  },
);

const createManyCourseIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await courseService.createManyCourse(req.body as ICourse[]);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Courses created successfully",
      data: result,
    });
  },
);

const getAllCoursesFromDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const query = courseValidation.getCoursesQuerySchema.parse(req.query);
    const result = await courseService.getAllCourses(query);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Courses retrieved successfully",
      meta: result.meta,
      data: result.data,
    });
  },
);

const updateCourseStatusIntoDB = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const status = req.body.status;
    const courseId = req.body.courseId;
    const result = await courseService.updateCourseStatus(
      courseId as string,
      status as CourseStatus,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Discipline created successfully",
      data: result,
    });
  },
);

const offerCourseForNewTerm = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const termId = req.body.termId;
    const courseId = req.body.courseId;
    const disciplineId = req.body.disciplineId;
    const academicTerm = req.body.academicTerm;
    const academicYear = req.body.academicYear;
    const result = await courseService.offerCourse(
      courseId as string,
      disciplineId as string,
      termId as string,
      academicTerm as string,
      academicYear as string,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Course has been offered for new academic term",
      data: result,
    });
  },
);

const getOfferCourses = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const filters = courseValidation.getOfferedCoursesQuerySchema.parse(
      req.query,
    );
    const result = await courseService.getOfferCourses(filters);

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "All Offered Courses",
      meta: result.meta,
      data: result.data,
    });
  },
);

const getSignleOfferCourse = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await courseService.getSingleOfferedCourse(
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Offered Course",
      data: result,
    });
  },
);

const assignCourseTeacher = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await courseService.assignTeacherToCourse(
      req.body as IAssignTeachersPayload,
      req.params.id as string,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Teachers added to the course",
      data: result,
    });
  },
);
const removeCourseTeacher = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await courseService.removeTeacherFromCourse(
      req.body.teacherId as string,
      req.params.id as string,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Teachers removed from the course",
      data: result,
    });
  },
);

const offerMultipleCoursesforNewTerm = catchAsync(
  async (req: Request, res: Response) => {
    const { courseIds, disciplineId, termId, academicTerm, academicYear } =
      req.body;

    const result = await courseService.offerMultipleCourses(
      courseIds,
      disciplineId,
      termId,
      academicTerm,
      academicYear,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Courses offered successfully",
      data: result,
    });
  },
);

const updateMultipleOfferedCourseStatus = catchAsync(
  async (req: Request, res: Response) => {
    const { ids, status } = req.body;
    const result = await courseService.updateMultipleOfferedCourseStatus(
      ids,
      status,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "Offered course statuses updated successfully",
      data: result,
    });
  },
);

const updateOfferedCourse = catchAsync(async (req: Request, res: Response) => {
  const result = await offeredCourseCorrection.updateOfferedCourse(
    req.params.id as string,
    req.body,
    scopeOf(req.user),
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Offered course changed",
    data: result,
  });
});

const cancelOfferedCourse = catchAsync(async (req: Request, res: Response) => {
  const result = await offeredCourseCorrection.cancelOfferedCourse(
    req.params.id as string,
    scopeOf(req.user),
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Offer cancelled",
    data: result,
  });
});

export const courseController = {
  createCourseIntoDB,
  createManyCourseIntoDB,
  getAllCoursesFromDB,
  updateCourseStatusIntoDB,
  offerCourseForNewTerm,
  offerMultipleCoursesforNewTerm,
  getOfferCourses,
  getSignleOfferCourse,
  assignCourseTeacher,
  removeCourseTeacher,
  updateMultipleOfferedCourseStatus,
  updateOfferedCourse,
  cancelOfferedCourse,
};
