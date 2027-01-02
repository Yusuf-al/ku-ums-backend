import { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { scopeOf } from "../../utils/disciplineScope";
import httpStatus from "http-status";
import { requireDiscipline } from "../../utils/profileAccess";
import { draftClassSchedule as draftSchedule } from "./cs.draft";
import { classChangeService } from "./classChange.service";
import { classScheduleService } from "./cs.service";
import {
  classDateSchema,
  classScheduleQuerySchema,
  freeTimesQuerySchema,
} from "./cs.validation";

const createNewClassSchedule = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await classScheduleService.createClassSchedule(
      req.body,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Class Schedule created successfully",
      data: result,
    });
  },
);

const createMultipleClassSchedules = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await classScheduleService.createMultipleClassSchedules(
      req.body,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: `${result.length} class schedule(s) created successfully`,
      data: result,
    });
  },
);

const draftClassSchedule = catchAsync(async (req: Request, res: Response) => {
  const result = await draftSchedule(req.body, requireDiscipline(req.user));

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Draft class schedule created",
    data: result,
  });
});

const createBulkClassSchedules = catchAsync(
  async (req: Request, res: Response) => {
    const result = await classScheduleService.createClassSchedules(
      req.body,
      scopeOf(req.user),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: `${result.length} class schedule(s) created successfully`,
      data: result,
    });
  },
);

const studentCoursesClassSchedule = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const studentId = req.user.sid;
    const result =
      await classScheduleService.getStudentRegisteredCourseSchedule(
        studentId as string,
      );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Student class schedule retrived successfully",
      data: result,
    });
  },
);
const teacherClassSchedule = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const teacherId = req.user.tid;
    const result = await classScheduleService.getTeacherAssignedCourseSchedule(
      teacherId as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.CREATED,
      message: "Teacher class Schedule retrived successfully",
      data: result,
    });
  },
);

const allCoursesClassSchedule = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await classScheduleService.getAllCourseSchedule(
      classScheduleQuerySchema.parse(req.query),
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: "All Courses class Schedule retrived successfully",
      data: result,
    });
  },
);

const ClassScheduleById = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    const result = await classScheduleService.getClassScheduleById(
      req.params.id as string,
    );

    sendResponse(res, {
      success: true,
      statusCode: httpStatus.OK,
      message: " class Schedule retrived successfully",
      data: result,
    });
  },
);

const updateClassSchedule = catchAsync(async (req: Request, res: Response) => {
  const result = await classScheduleService.updateClassSchedule(
    req.params.classScheduleId as string,
    req.body,
    scopeOf(req.user),
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Class schedule updated successfully",
    data: result,
  });
});

const deleteClassSchedule = catchAsync(async (req: Request, res: Response) => {
  await classScheduleService.deleteClassSchedule(
    req.params.classScheduleId as string,
    scopeOf(req.user),
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Class schedule deleted successfully",
    data: null,
  });
});

/** One class on one date, from "/:classScheduleId/dates/:date" */
const classOnDate = (req: Request) =>
  [
    req.user.tid as string,
    req.params.classScheduleId as string,
    classDateSchema.parse(req.params.date),
  ] as const;

const freeTimesForClass = catchAsync(async (req: Request, res: Response) => {
  const { newDate } = freeTimesQuerySchema.parse(req.query);
  const result = await classChangeService.getFreeTimes(
    ...classOnDate(req),
    newDate,
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Free times retrieved successfully",
    data: result,
  });
});

const cancelClass = catchAsync(async (req: Request, res: Response) => {
  const result = await classChangeService.cancelClass(
    ...classOnDate(req),
    req.body,
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Class cancelled. The class has been told",
    data: result,
  });
});

const moveClass = catchAsync(async (req: Request, res: Response) => {
  const result = await classChangeService.moveClass(
    ...classOnDate(req),
    req.body,
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Class moved. The class has been told",
    data: result,
  });
});

const restoreClass = catchAsync(async (req: Request, res: Response) => {
  const result = await classChangeService.restoreClass(...classOnDate(req));

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Class put back. The class has been told",
    data: result,
  });
});

export const classScheduleController = {
  freeTimesForClass,
  cancelClass,
  moveClass,
  restoreClass,
  createNewClassSchedule,
  createMultipleClassSchedules,
  draftClassSchedule,
  createBulkClassSchedules,
  studentCoursesClassSchedule,
  teacherClassSchedule,
  allCoursesClassSchedule,
  ClassScheduleById,
  updateClassSchedule,
  deleteClassSchedule,
};
