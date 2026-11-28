import { register } from "module";
import {
  OfferedCourseStatus,
  Prisma,
  TermRegistrationStatus,
  TermStatus,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import {
  ICreateTerm,
  ITermRegistrationPayload,
  ITermRegistrationQuery,
  IUpdateTerm,
} from "./term.interface";
import { IGetTermsQuery } from "./term.validation";
import { calculatePagination } from "../../utils/paginationHelper";

const STUDENT_VISIBLE_STATUSES: TermStatus[] = [
  TermStatus.REGISTRATION_OPEN,
  TermStatus.IN_PROGRESS,
];

const FULL_ACCESS_ROLES = ["STAFF", "SUPER_ADMIN"];

const createAcademicTerm = async (payload: ICreateTerm) => {
  const exists = await prisma.academicTerm.findUnique({
    where: {
      year_termNo_academicSession: {
        year: payload.year,
        termNo: payload.termNo,
        academicSession: payload.academicSession,
      },
    },
  });
  if (exists) throw new Error("Academic term already exists");

  // only one current term at a time
  return prisma.$transaction(async (tx) => {
    if (payload.isCurrent) {
      await tx.academicTerm.updateMany({
        where: { isCurrent: true },
        data: { isCurrent: false },
      });
    }
    return tx.academicTerm.create({ data: payload });
  });
};

const updateAcademicTerm = async (payload: IUpdateTerm, termId: string) => {
  const existing = await prisma.academicTerm.findUnique({
    where: { id: termId },
  });
  if (!existing) throw new Error("Academic term not found"); // use your ApiError(404)

  // Merge: undefined keeps the stored value, null clears it
  const merged = { ...existing, ...payload };

  if (merged.endDate && merged.endDate < merged.startDate) {
    throw new Error("End date must be on or after the start date");
  }

  if (
    merged.registrationStart &&
    merged.registrationEnd &&
    merged.registrationEnd < merged.registrationStart
  ) {
    throw new Error(
      "Registration end date must be on or after registration start date",
    );
  }

  if (
    merged.status === TermStatus.REGISTRATION_OPEN &&
    (!merged.registrationStart || !merged.registrationEnd)
  ) {
    throw new Error(
      "Registration dates are required when status is REGISTRATION_OPEN",
    );
  }

  return prisma.academicTerm.update({
    where: { id: termId },
    data: payload,
  });
};

const getAcademicTerm = async (termId: string, role?: string) => {
  const hasFullAccess = !!role && FULL_ACCESS_ROLES.includes(role);

  const term = await prisma.academicTerm.findFirst({
    where: {
      id: termId,
      ...(!hasFullAccess && { status: { in: STUDENT_VISIBLE_STATUSES } }),
    },
  });

  if (!term) throw AppError.notFound("Academic term not found");
  return term;
};

const getAllAcademicTerm = async (role?: string) => {
  const hasFullAccess = !!role && FULL_ACCESS_ROLES.includes(role);

  return prisma.academicTerm.findMany({
    where: hasFullAccess
      ? undefined
      : { status: { in: STUDENT_VISIBLE_STATUSES } },
    orderBy: [{ year: "desc" }, { termNo: "desc" }],
  });
};

// `studentId` must come from the logged-in user (req.user), NOT from the request body

const termRegistration = async (
  studentId: string, // Student.id from the logged-in user's token, not from req.body
  payload: ITermRegistrationPayload,
) => {
  const {
    academicTermId,
    academicSession,
    academicYear,
    academicRegTerm,
    remarks,
    courses,
  } = payload;

  const offeredCourseIds = courses.map((course) => course.id);

  // ---------- Reads and validation (outside the transaction) ----------

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true, disciplineId: true, status: true },
  });

  if (!student) throw AppError.notFound("Student not found");
  if (student.status !== "ACTIVE") {
    throw AppError.badRequest("This student is not active");
  }

  const academicTerm = await prisma.academicTerm.findUnique({
    where: { id: academicTermId },
  });

  if (!academicTerm) throw AppError.notFound("Academic term not found");

  if (academicSession && academicTerm.academicSession !== academicSession) {
    throw AppError.badRequest(
      "Academic session does not match the selected term",
    );
  }

  if (academicTerm.status !== TermStatus.REGISTRATION_OPEN) {
    throw AppError.badRequest("Registration has ended for this term");
  }

  // Registration window: both dates must be set and now must fall between them
  // const now = new Date();
  // const { registrationStart, registrationEnd } = academicTerm;

  // if (!registrationStart || !registrationEnd) {
  //   throw AppError.badRequest("Registration dates are not set for this term");
  // }
  // if (now < registrationStart) {
  //   throw AppError.badRequest("Registration has not started yet for this term");
  // }
  // if (now > registrationEnd) {
  //   throw AppError.badRequest("Registration has ended for this term");
  // }

  // Friendly early error (same student + same term only)

  const existingRegistration = await prisma.studentTermRegistration.findUnique({
    where: {
      studentId_academicTermId: { studentId: student.id, academicTermId },
    },
    select: { id: true },
  });
  if (existingRegistration) {
    throw AppError.conflict(
      "The student is already registered for this academic term",
    );
  }

  const offeredCourses = await prisma.offeredCourse.findMany({
    where: {
      id: { in: offeredCourseIds },
      termId: academicTermId,
      disciplineId: student.disciplineId,
      academicYear,
      academicTerm: academicRegTerm,
      status: OfferedCourseStatus.OPEN, //
    },
    select: { id: true },
  });

  if (offeredCourses.length !== offeredCourseIds.length) {
    const foundIds = new Set(offeredCourses.map((o) => o.id));
    const missing = offeredCourseIds.filter((id) => !foundIds.has(id));
    throw AppError.badRequest(
      `${missing.length} selected course(s) are not offered for this term, year and discipline`,
    );
  }

  // ---------- Writes (atomic) ----------

  try {
    return await prisma.$transaction(async (tx) => {
      // Safe if the enrollment already exists
      await tx.studentTermEnrollment.upsert({
        where: {
          studentId_termId: { studentId: student.id, termId: academicTerm.id },
        },
        create: { studentId: student.id, termId: academicTerm.id },
        update: {},
      });

      return tx.studentTermRegistration.create({
        data: {
          studentId: student.id,
          academicTermId,
          status: TermRegistrationStatus.PENDING,
          remarks,
          academicRegTerm,
          academicYear,
          courses: {
            create: offeredCourses.map((offered) => ({
              offeredCourseId: offered.id,
            })),
          },
        },
        include: {
          student: {
            select: {
              id: true,
              studentId: true,
              user: { select: { id: true, uid: true, name: true } },
              discipline: true,
            },
          },
          academicTerm: true,
          courses: {
            include: {
              offeredCourse: { include: { course: true, term: true } },
            },
          },
        },
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      // Shows which table/fields caused the conflict, check your server logs
      console.error("Unique constraint failed:", {
        studentId: student.id,
        academicTermId,
        meta: error.meta,
      });
      throw AppError.conflict(
        "Registration conflicts with an existing record. Please try again or contact the administrator",
      );
    }
    throw error;
  }
};

const getStudentRegisteredCourse = async (studentId: string) => {
  const student = await prisma.student.findFirst({
    where: { id: studentId },
    select: { id: true },
  });

  if (!student) {
    throw AppError.notFound("Student not found");
  }

  const registeredTerm = await prisma.studentTermRegistration.findFirst({
    where: { studentId: student.id },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });

  if (!registeredTerm) {
    throw AppError.notFound("Registration not found");
  }

  const registeredCourses = await prisma.studentTermRegistrationCourse.findMany(
    {
      where: { registrationId: registeredTerm.id },
      select: {
        id: true,
        offeredCourse: {
          select: {
            id: true,
            academicTerm: true,
            academicYear: true,
            instructorIds: true,
            chatGroup: true,
            status: true,
            course: {
              select: { id: true, courseCode: true, title: true, credit: true },
            },
            discipline: { select: { name: true, code: true } },
            term: {
              select: {
                termNo: true,
                name: true,
                academicSession: true,
                year: true,
              },
            },
            classSchedules: {
              select: {
                day: true,
                startTime: true,
                endTime: true,
              },
            },
            assessmentComponents: {
              orderBy: { displayOrder: "asc" },
              select: {
                id: true,
                name: true,
                maxMarks: true,
                weightPercentage: true,
                status: true,
                // ONLY the logged-in student's mark, and only if marks were given
                studentMarks: {
                  where: {
                    marksObtained: { not: null },
                    studentCourseResult: {
                      enrollment: { studentId: student.id },
                    },
                  },
                  select: {
                    remarks: true,
                    marksObtained: true,
                    evaluatedAt: true,
                  },
                },
              },
            },
          },
        },
      },
    },
  );

  return registeredCourses.map(({ offeredCourse }) => ({
    ...offeredCourse,
    assessmentComponents: offeredCourse.assessmentComponents.map(
      ({ studentMarks, ...assessment }) => {
        const mark = studentMarks[0]; // at most one per student (unique constraint)
        return {
          ...assessment,
          maxMarks: Number(assessment.maxMarks),
          weightPercentage: Number(assessment.weightPercentage),
          myMark: mark
            ? {
                marksObtained: Number(mark.marksObtained),
                remarks: mark.remarks,
                evaluatedAt: mark.evaluatedAt,
              }
            : null,
        };
      },
    ),
  }));
};

const allowedStatusTransitions: Record<
  TermRegistrationStatus,
  TermRegistrationStatus[]
> = {
  DRAFT: ["PENDING", "CANCELLED"],
  PENDING: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["CANCELLED"],
  REJECTED: ["PENDING", "CANCELLED"],
  CANCELLED: [],
};

const StudentRegistrationStatusUpdate = async (
  registrationId: string,
  status: TermRegistrationStatus,
) => {
  const registration = await prisma.studentTermRegistration.findUnique({
    where: {
      id: registrationId,
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!registration) {
    throw AppError.notFound("No registration found");
  }

  // Prevent updating to the existing status
  if (registration.status === status) {
    throw AppError.badRequest(`Registration is already ${status}`);
  }

  // Validate status transition
  const allowedStatuses = allowedStatusTransitions[registration.status];

  if (!allowedStatuses.includes(status)) {
    throw AppError.badRequest(
      `Cannot change registration status from ${registration.status} to ${status}`,
    );
  }

  await prisma.studentTermRegistration.update({
    where: {
      id: registrationId,
    },
    data: {
      status,
    },
  });

  return {
    message: `Registration status has been updated to ${status}`,
    status,
  };
};

// const searchableFields = ["name", "studentId"];

const getAllTermRegistrations = async (query: ITermRegistrationQuery) => {
  const {
    searchTerm,
    name,
    studentId,
    academicYear,
    academicTerm,
    status,
    disciplineId,
  } = query;

  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(query);

  const andConditions: Prisma.StudentTermRegistrationWhereInput[] = [];

  // Searching: student name or student ID
  if (searchTerm) {
    andConditions.push({
      OR: [
        {
          student: {
            user: { name: { contains: searchTerm, mode: "insensitive" } },
          },
        },
        {
          student: {
            studentId: { contains: searchTerm, mode: "insensitive" },
          },
        },
      ],
    });
  }

  // Exact-field filters on the student (optional, mirrors your student query)
  if (name) {
    andConditions.push({
      student: { user: { name: { contains: name, mode: "insensitive" } } },
    });
  }

  if (studentId) {
    andConditions.push({
      student: { studentId: { equals: studentId } },
    });
  }

  // Filtering: year, term, status
  if (academicYear) {
    andConditions.push({ academicYear: { equals: academicYear } });
  }

  if (academicTerm) {
    andConditions.push({ academicRegTerm: { equals: academicTerm as any } });
  }

  if (status) {
    andConditions.push({ status: { equals: status as any } });
  }

  if (disciplineId) {
    andConditions.push({ student: { disciplineId: disciplineId } });
  }

  const whereConditions: Prisma.StudentTermRegistrationWhereInput =
    andConditions.length > 0 ? { AND: andConditions } : {};

  const [data, total] = await Promise.all([
    prisma.studentTermRegistration.findMany({
      where: whereConditions,
      skip,
      take: limit,
      orderBy: { [sortBy || "registeredAt"]: sortOrder || "desc" },
      select: {
        id: true,
        academicRegTerm: true,
        academicYear: true,
        registeredAt: true,
        status: true,
        courses: {
          select: {
            offeredCourse: {
              select: {
                disciplineId: true,
                course: {
                  select: { title: true, courseCode: true, credit: true },
                },
              },
            },
          },
        },
        academicTerm: {
          select: { academicSession: true, name: true, termNo: true },
        },
        student: {
          select: {
            id: true,
            studentId: true,
            disciplineId: true,
            user: { select: { name: true } },
            discipline: { select: { name: true, code: true } },
          },
        },
      },
    }),
    prisma.studentTermRegistration.count({ where: whereConditions }),
  ]);

  return {
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    data,
  };
};

const getSingleTermRegistration = async (id: string) => {
  const result = await prisma.studentTermRegistration.findUnique({
    where: { id },
    select: {
      id: true,
      academicRegTerm: true,
      academicYear: true,
      registeredAt: true,
      status: true,
      courses: {
        select: {
          offeredCourse: {
            select: {
              course: {
                select: { title: true, courseCode: true, credit: true },
              },
            },
          },
        },
      },
      academicTerm: {
        select: { academicSession: true, name: true, termNo: true },
      },
      student: {
        select: {
          id: true,
          studentId: true,
          user: { select: { name: true } },
          discipline: { select: { name: true, code: true } },
        },
      },
    },
  });

  if (!result) {
    throw AppError.notFound("Term registration not found");
  }

  return result;
};

const updateTermRegistrationStatus = async (
  ids: string | string[],
  status: TermRegistrationStatus,
) => {
  const uniqueIds = [...new Set(Array.isArray(ids) ? ids : [ids])];

  if (uniqueIds.length === 0) {
    throw AppError.badRequest("No registration ids provided");
  }

  const existing = await prisma.studentTermRegistration.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true },
  });

  const existingIds = existing.map((r) => r.id);
  const notFoundIds = uniqueIds.filter((id) => !existingIds.includes(id));

  if (existingIds.length === 0) {
    throw AppError.notFound("Term registration not found");
  }

  const { count } = await prisma.studentTermRegistration.updateMany({
    where: { id: { in: existingIds } },
    data: { status },
  });

  return {
    status,
    updatedCount: count,
    notFoundIds,
  };
};

export const termService = {
  createAcademicTerm,
  updateAcademicTerm,
  getAcademicTerm,
  getAllAcademicTerm,
  termRegistration,
  getStudentRegisteredCourse,
  StudentRegistrationStatusUpdate,
  getAllTermRegistrations,
  getSingleTermRegistration,
  updateTermRegistrationStatus,
};
