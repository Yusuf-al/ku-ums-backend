import {
  CourseStatus,
  OfferedCourseStatus,
  Prisma,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { assertInScope, DisciplineScope } from "../../utils/disciplineScope";
import { prisma } from "../../lib/prisma";
import { capitalize } from "../../utils/capitalize";
import { calculatePagination } from "../../utils/paginationHelper";
import {
  assertTermAllows,
  lockTerm,
  OFFERED_NOW,
  ON_COURSE_LIST,
} from "../../utils/termLifecycle";
import { assertTeachersFree } from "../classchedule/cs.conflicts";
import {
  IAssignTeachersPayload,
  ICourse,
  IOfferedCourseFilters,
} from "./course.interface";
import { IGetCoursesQuery } from "./course.validation";

const normalizeCourse = (course: ICourse) => ({
  ...course,
  courseCode: course.courseCode.trim(),
  title: capitalize(course.title.trim()),
});

// Create a single course
const createCourse = async (payload: ICourse) => {
  const course = normalizeCourse(payload);

  const discipline = await prisma.discipline.findUnique({
    where: {
      id: course.disciplineId,
    },
    select: {
      id: true,
    },
  });

  if (!discipline) {
    throw AppError.badRequest("Discipline does not exist");
  }

  const existingCourse = await prisma.course.findFirst({
    where: {
      title: {
        equals: course.title,
        mode: "insensitive",
      },
      courseCode: {
        equals: course.courseCode,
        mode: "insensitive",
      },
    },
  });

  if (existingCourse) {
    throw AppError.conflict(
      `Course "${course.title}" (${course.courseCode}) already exists`,
    );
  }

  return prisma.course.create({
    data: course,
    include: {
      discipline: {
        select: {
          name: true,
          code: true,
        },
      },
    },
  });
};

// Create multiple courses
const createManyCourse = async (payload: ICourse[]) => {
  if (!payload.length) {
    throw AppError.badRequest("Please provide at least one course");
  }

  const courses = payload.map(normalizeCourse);

  // Check duplicates within the request
  const uniqueCourses = new Set<string>();

  for (const course of courses) {
    const key = `${course.title.toLowerCase()}-${course.courseCode.toLowerCase()}`;

    if (uniqueCourses.has(key)) {
      throw AppError.conflict(
        `Duplicate course in request: ${course.title} (${course.courseCode})`,
      );
    }

    uniqueCourses.add(key);
  }

  // Verify all referenced disciplines exist
  const disciplineIds = [
    ...new Set(courses.map((course) => course.disciplineId)),
  ];

  const existingDisciplines = await prisma.discipline.findMany({
    where: {
      id: {
        in: disciplineIds,
      },
    },
    select: {
      id: true,
    },
  });

  const existingDisciplineIds = new Set(
    existingDisciplines.map((discipline) => discipline.id),
  );

  const invalidDisciplineIds = disciplineIds.filter(
    (id) => !existingDisciplineIds.has(id),
  );

  if (invalidDisciplineIds.length > 0) {
    throw AppError.badRequest(
      `Invalid discipline ID(s): ${invalidDisciplineIds.join(", ")}`,
    );
  }

  // Check existing courses by title and course code
  const existingCourses = await prisma.course.findMany({
    where: {
      OR: courses.map((course) => ({
        title: {
          equals: course.title,
          mode: "insensitive",
        },
        courseCode: {
          equals: course.courseCode,
          mode: "insensitive",
        },
      })),
    },
    select: {
      title: true,
      courseCode: true,
    },
  });

  if (existingCourses.length > 0) {
    throw AppError.conflict(
      `Course(s) already exist: ${existingCourses
        .map((course) => `${course.title} (${course.courseCode})`)
        .join(", ")}`,
    );
  }

  // Create all courses
  return prisma.course.createMany({
    data: courses,
  });
};

const COURSE_SORT_FIELDS = [
  "title",
  "courseCode",
  "credit",
  "status",
  "createdAt",
];

const getAllCourses = async (query: IGetCoursesQuery) => {
  const { searchTerm, discipline, credit, status, type, isOffered } = query;
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(query);

  const where: Prisma.CourseWhereInput = {
    ...(status && { status }),
    ...(isOffered !== undefined && {
      offeredCourses: isOffered ? { some: OFFERED_NOW } : { none: OFFERED_NOW },
    }),
    ...(type && { type: type as any }), // see note on type below
    ...(credit !== undefined && { credit }),
    ...(discipline && {
      discipline: { name: { equals: discipline, mode: "insensitive" } },
    }),
    ...(searchTerm && {
      OR: [
        { title: { contains: searchTerm, mode: "insensitive" } },
        { discipline: { name: { contains: searchTerm, mode: "insensitive" } } },
      ],
    }),
  };

  const orderField =
    sortBy && COURSE_SORT_FIELDS.includes(sortBy) ? sortBy : "createdAt";
  const orderDir = sortOrder === "asc" ? "asc" : "desc";

  const [courses, total] = await Promise.all([
    prisma.course.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ [orderField]: orderDir }, { id: "asc" }],
      include: {
        discipline: { select: { name: true, code: true } },
        offeredCourses: { where: OFFERED_NOW, select: { id: true }, take: 1 },
      },
      omit: {
        createdAt: true,
        updatedAt: true,
        disciplineId: true,
        isOffered: true,
      },
    }),
    prisma.course.count({ where }),
  ]);

  return {
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    data: courses.map(({ offeredCourses, ...course }) => ({
      ...course,
      isOffered: offeredCourses.length > 0,
    })),
  };
};

const updateCourseStatus = async (courseId: string, status: CourseStatus) => {
  if (!courseId?.trim()) {
    throw AppError.badRequest("Course ID is required.");
  }

  if (!Object.values(CourseStatus).includes(status)) {
    throw AppError.badRequest("Invalid course status.");
  }

  const course = await prisma.course.update({
    where: {
      id: courseId,
    },
    data: {
      status,
    },
    select: {
      id: true,
      courseCode: true,
      title: true,
      status: true,
      updatedAt: true,
    },
  });

  return course;
};

const offerCourse = async (
  courseId: string,
  disciplineId: string,
  termId: string,
  academicTerm: string,
  academicYear: string,
  scope: DisciplineScope,
) => {
  // Trim once so we validate and store the same cleaned values.
  const cleanCourseId = courseId?.trim();
  const cleanTermId = termId?.trim();
  const cleanDisciplineId = disciplineId?.trim();
  const cleanAcademicTerm = academicTerm?.trim();
  const cleanAcademicYear = academicYear?.trim();

  if (!cleanCourseId) {
    throw AppError.badRequest("Course ID is required.");
  }
  if (!cleanTermId) {
    throw AppError.badRequest("Academic session ID is required.");
  }
  if (!cleanDisciplineId) {
    throw AppError.badRequest("Academic discipline ID is required.");
  }
  assertInScope(scope, cleanDisciplineId, "offered courses");
  if (!cleanAcademicTerm) {
    throw AppError.badRequest("Academic term is required.");
  }
  if (!cleanAcademicYear) {
    throw AppError.badRequest("Academic year is required.");
  }

  return prisma.$transaction(async (tx) => {
    const course = await tx.course.findUnique({
      where: { id: cleanCourseId },
      select: {
        id: true,
        courseCode: true,
        title: true,
        status: true,
        disciplineId: true,
      },
    });

    if (!course) {
      throw AppError.notFound("Course not found.");
    }

    if (course.status !== CourseStatus.ACTIVE) {
      throw AppError.badRequest("Only active courses can be offered.");
    }

    const term = await lockTerm(tx, cleanTermId, "SHARE");
    assertTermAllows(term, "OFFER_COURSE");

    const discipline = await tx.discipline.findUnique({
      where: { id: cleanDisciplineId },
      select: { id: true, name: true, code: true },
    });

    if (!discipline) {
      throw AppError.notFound("Discipline not found.");
    }

    // One offer per discipline and session, whatever the year and term
    const alreadyOffered = await tx.offeredCourse.findFirst({
      where: {
        courseId: course.id,
        termId: term.id,
        disciplineId: discipline.id,
      },
      select: { academicYear: true, academicTerm: true },
    });

    if (alreadyOffered) {
      throw AppError.badRequest(
        `This course is already offered in this session for ${alreadyOffered.academicYear}, ${alreadyOffered.academicTerm}. If that was a mistake, change or cancel it in Offered Courses`,
      );
    }

    const offeredCourse = await tx.offeredCourse.create({
      data: {
        courseId: course.id,
        termId: term.id,
        disciplineId: discipline.id,
        academicTerm: cleanAcademicTerm,
        academicYear: cleanAcademicYear,
      },
      select: {
        id: true,
        courseId: true,
        termId: true,
        disciplineId: true,
        academicTerm: true, // now returned, so you can see they were saved
        academicYear: true,
      },
    });

    return offeredCourse;
  });
};

const offerMultipleCourses = async (
  courseIds: string[],
  disciplineId: string,
  termId: string,
  academicTerm: string,
  academicYear: string,
  scope: DisciplineScope,
) => {
  // Trim and de-duplicate
  const cleanCourseIds = [
    ...new Set((courseIds ?? []).map((id) => id?.trim()).filter(Boolean)),
  ];
  const cleanTermId = termId?.trim();
  const cleanDisciplineId = disciplineId?.trim();
  const cleanAcademicTerm = academicTerm?.trim();
  const cleanAcademicYear = academicYear?.trim();

  if (cleanCourseIds.length === 0) {
    throw AppError.badRequest("At least one course is required.");
  }
  if (!cleanTermId)
    throw AppError.badRequest("Academic session ID is required.");
  if (!cleanDisciplineId)
    throw AppError.badRequest("Academic discipline ID is required.");
  assertInScope(scope, cleanDisciplineId, "offered courses");
  if (!cleanAcademicTerm)
    throw AppError.badRequest("Academic term is required.");
  if (!cleanAcademicYear)
    throw AppError.badRequest("Academic year is required.");

  return prisma.$transaction(async (tx) => {
    const courses = await tx.course.findMany({
      where: { id: { in: cleanCourseIds } },
      select: { id: true, courseCode: true, status: true },
    });

    // Any id that was not found
    const foundIds = new Set(courses.map((c) => c.id));
    const missing = cleanCourseIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      throw AppError.notFound(`Course not found: ${missing.join(", ")}`);
    }

    // Any course that is not active
    const inactive = courses.filter((c) => c.status !== CourseStatus.ACTIVE);
    if (inactive.length > 0) {
      throw AppError.badRequest(
        `Only active courses can be offered. Inactive: ${inactive
          .map((c) => c.courseCode)
          .join(", ")}`,
      );
    }

    const term = await lockTerm(tx, cleanTermId, "SHARE");
    assertTermAllows(term, "OFFER_COURSE");

    const discipline = await tx.discipline.findUnique({
      where: { id: cleanDisciplineId },
      select: { id: true },
    });
    if (!discipline) throw AppError.notFound("Discipline not found.");

    // One offer per discipline and session, whatever the year and term
    const alreadyOffered = await tx.offeredCourse.findMany({
      where: {
        courseId: { in: cleanCourseIds },
        termId: term.id,
        disciplineId: discipline.id,
      },
      select: {
        academicYear: true,
        academicTerm: true,
        course: { select: { courseCode: true } },
      },
    });

    if (alreadyOffered.length > 0) {
      throw AppError.badRequest(
        `Already offered: ${alreadyOffered
          .map(
            (o) =>
              `${o.course.courseCode} (${o.academicYear}, ${o.academicTerm})`,
          )
          .join(
            ", ",
          )}. If that was a mistake, change or cancel it in Offered Courses`,
      );
    }

    await tx.offeredCourse.createMany({
      data: cleanCourseIds.map((courseId) => ({
        courseId,
        termId: term.id,
        disciplineId: discipline.id,
        academicTerm: cleanAcademicTerm,
        academicYear: cleanAcademicYear,
      })),
    });

    return tx.offeredCourse.findMany({
      where: {
        courseId: { in: cleanCourseIds },
        termId: term.id,
        disciplineId: discipline.id,
        academicTerm: cleanAcademicTerm,
        academicYear: cleanAcademicYear,
      },
      select: {
        id: true,
        courseId: true,
        termId: true,
        disciplineId: true,
        academicTerm: true,
        academicYear: true,
      },
    });
  });
};

const OFFERED_COURSE_SORT_FIELDS = [
  "academicYear",
  "academicTerm",
  "createdAt",
];
const getOfferCourses = async (filters: IOfferedCourseFilters = {}) => {
  const { academicYear, academicTerm, disciplineId, termId } = filters;
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(filters);

  const where: Prisma.OfferedCourseWhereInput = {
    ...(academicYear && { academicYear }),
    ...(academicTerm && { academicTerm }),
    ...(disciplineId && { disciplineId }),
    ...(termId && { termId }),
  };

  const orderField =
    sortBy && OFFERED_COURSE_SORT_FIELDS.includes(sortBy)
      ? sortBy
      : "createdAt";
  const orderDir = sortOrder === "asc" ? "asc" : "desc";

  const [data, total] = await Promise.all([
    prisma.offeredCourse.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ [orderField]: orderDir }, { id: "asc" }],
      include: {
        instructors: {
          select: {
            teacher: { select: { id: true, user: { select: { name: true } } } },
          },
        },
        course: {
          select: {
            id: true,
            courseCode: true,
            title: true,
            credit: true,
            discipline: {
              select: {
                name: true,
                code: true,
                id: true,
              },
            },
          },
        },
        discipline: { select: { id: true, name: true, code: true } },
        _count: { select: { studentRegistrations: true, classSchedules: true } },
        term: {
          select: {
            termNo: true,
            name: true,
            academicSession: true,
            year: true,
          },
        },
      },
    }),
    prisma.offeredCourse.count({ where }),
  ]);

  return {
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    data,
  };
};

const getSingleOfferedCourse = async (offerCourseId: string) => {
  const offeredCourse = await prisma.offeredCourse.findFirst({
    where: {
      id: offerCourseId,
    },
    include: {
      discipline: {
        select: {
          id: true,
          name: true,
          code: true,
        },
      },

      course: {
        select: {
          title: true,
          courseCode: true,
          credit: true,
          disciplineId: true,
          discipline: {
            select: {
              name: true,
              code: true,
            },
          },
        },
      },

      term: {
        select: {
          id: true,
          year: true,
          academicSession: true,
          name: true,
        },
      },
      chatGroup: true,
      instructors: {
        select: {
          teacher: {
            select: {
              id: true,
              employeeOId: true,
              designation: true,
              school: {
                select: {
                  name: true,
                },
              },
              discipline: {
                select: {
                  name: true,
                  code: true,
                },
              },
              user: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      },
      classSchedules: {
        select: {
          day: true,
          startTime: true,
          endTime: true,
        },
      },

      // Registered students
      studentRegistrations: {
        where: ON_COURSE_LIST,
        select: {
          id: true,
          registeredAt: true,

          registration: {
            select: {
              id: true,
              student: {
                select: {
                  id: true,
                  studentId: true,
                  admissionSession: true,
                  discipline: {
                    select: {
                      id: true,
                      name: true,
                      code: true,
                    },
                  },
                  user: {
                    select: {
                      name: true,
                      email: true,
                      phone: true,
                      profileImage: true,
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: {
          registeredAt: "asc",
        },
      },
    },

    omit: {
      disciplineId: true,
      termId: true,
      courseId: true,
      createdAt: true,
      updatedAt: true,
      capacity: true,
    },
  });

  if (!offeredCourse) {
    throw AppError.notFound("Offered course not found");
  }

  return offeredCourse;
};

const assignTeacherToCourse = async (
  payload: IAssignTeachersPayload,
  offeredCourseId: string,
  scope: DisciplineScope,
) => {
  // 1. Normalise input (remove duplicates / empty values)
  const teacherIds = [...new Set((payload.teacherIds ?? []).filter(Boolean))];

  if (teacherIds.length === 0) {
    throw AppError.badRequest("At least one teacher id is required");
  }

  if (
    payload.leadInstructorId &&
    !teacherIds.includes(payload.leadInstructorId)
  ) {
    throw AppError.badRequest(
      "Lead instructor must be one of the selected teachers",
    );
  }

  // 2. Offered course must exist
  const offeredCourse = await prisma.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: { id: true, disciplineId: true },
  });

  if (!offeredCourse) {
    throw AppError.notFound("Course is not offered");
  }
  assertInScope(scope, offeredCourse.disciplineId, "teacher assignments");

  // 3. Every teacher id must exist
  const teachers = await prisma.teacher.findMany({
    where: { id: { in: teacherIds } },
    select: { id: true },
  });

  if (teachers.length !== teacherIds.length) {
    const found = new Set(teachers.map((teacher) => teacher.id));
    const missing = teacherIds.filter((id) => !found.has(id));

    throw AppError.notFound(`Teacher not found: ${missing.join(", ")}`);
  }

  // 4. Create instructor rows + sync OfferedCourse.instructorIds atomically
  return prisma.$transaction(async (tx) => {
    await assertTeachersFree(tx, offeredCourseId, teacherIds);

    // skipDuplicates -> teachers already assigned are ignored instead of throwing
    await tx.offeredCourseInstructor.createMany({
      data: teacherIds.map((teacherId) => ({
        offeredCourseId,
        teacherId,
        isLeadInstructor: teacherId === payload.leadInstructorId,
      })),
      skipDuplicates: true,
    });

    // Only one lead instructor per course
    if (payload.leadInstructorId) {
      await tx.offeredCourseInstructor.updateMany({
        where: { offeredCourseId },
        data: { isLeadInstructor: false },
      });

      await tx.offeredCourseInstructor.update({
        where: {
          offeredCourseId_teacherId: {
            offeredCourseId,
            teacherId: payload.leadInstructorId,
          },
        },
        data: { isLeadInstructor: true },
      });
    }

    // Rebuild instructorIds from the source of truth (the join table)
    const assigned = await tx.offeredCourseInstructor.findMany({
      where: { offeredCourseId },
      select: { teacherId: true },
    });

    return tx.offeredCourse.update({
      where: { id: offeredCourseId },
      data: { instructorIds: assigned.map((row) => row.teacherId) },
      include: {
        instructors: {
          include: {
            teacher: {
              select: {
                id: true,
                employeeOId: true,
                designation: true,
                user: { select: { name: true, email: true } },
              },
            },
          },
          orderBy: { assignedAt: "asc" },
        },
      },
    });
  });
};

const removeTeacherFromCourse = async (
  teacherId: string,
  offeredCourseId: string,
  scope: DisciplineScope,
) => {
  // 1. The course has to belong to the discipline, and the teacher to the course
  const offeredCourse = await prisma.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: { disciplineId: true },
  });

  if (!offeredCourse) {
    throw AppError.notFound("Course is not offered");
  }
  assertInScope(scope, offeredCourse.disciplineId, "teacher assignments");

  const assignment = await prisma.offeredCourseInstructor.findUnique({
    where: {
      offeredCourseId_teacherId: { offeredCourseId, teacherId },
    },
    select: { id: true },
  });

  if (!assignment) {
    throw AppError.notFound("Teacher is not assigned to this course");
  }

  // 2. Delete the instructor row + sync OfferedCourse.instructorIds atomically
  return prisma.$transaction(async (tx) => {
    await tx.offeredCourseInstructor.delete({
      where: {
        offeredCourseId_teacherId: { offeredCourseId, teacherId },
      },
    });

    // Rebuild instructorIds from the source of truth (the join table)
    const remaining = await tx.offeredCourseInstructor.findMany({
      where: { offeredCourseId },
      select: { teacherId: true },
    });

    return tx.offeredCourse.update({
      where: { id: offeredCourseId },
      data: { instructorIds: remaining.map((row) => row.teacherId) },
      include: {
        instructors: {
          include: {
            teacher: {
              select: {
                id: true,
                employeeOId: true,
                designation: true,
                user: { select: { name: true, email: true } },
              },
            },
          },
          orderBy: { assignedAt: "asc" },
        },
      },
    });
  });
};

const updateMultipleOfferedCourseStatus = async (
  ids: string[],
  status: OfferedCourseStatus,
  scope: DisciplineScope,
) => {
  const uniqueIds = [...new Set(ids)];

  if (uniqueIds.length === 0) {
    throw AppError.badRequest("No offered course ids provided");
  }

  const existing = await prisma.offeredCourse.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, disciplineId: true },
  });
  for (const course of existing) {
    assertInScope(scope, course.disciplineId, "offered courses");
  }

  const existingIds = existing.map((c) => c.id);
  const notFoundIds = uniqueIds.filter((id) => !existingIds.includes(id));

  if (existingIds.length === 0) {
    throw AppError.notFound("No matching offered courses found");
  }

  const { count } = await prisma.offeredCourse.updateMany({
    where: { id: { in: existingIds } },
    data: { status },
  });

  return { status, updatedCount: count, notFoundIds };
};

export const courseService = {
  createCourse,
  createManyCourse,
  getAllCourses,
  updateCourseStatus,
  offerCourse,
  offerMultipleCourses,
  getOfferCourses,
  getSingleOfferedCourse,
  assignTeacherToCourse,
  removeTeacherFromCourse,
  updateMultipleOfferedCourseStatus,
};
