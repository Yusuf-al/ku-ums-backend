import {
  AcademicTerm,
  ExamScheduleStatus,
  OfferedCourseStatus,
  Prisma,
  TermRegistrationStatus,
  TermStatus,
  UserRole,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { assertInScope, DisciplineScope } from "../../utils/disciplineScope";
import { prisma } from "../../lib/prisma";
import {
  ICreateTerm,
  ITermRegistrationPayload,
  ITermRegistrationQuery,
  IUpdateTerm,
} from "./term.interface";
import { IGetTermsQuery } from "./term.validation";
import { calculatePagination } from "../../utils/paginationHelper";
import {
  ACTIVE_REGISTRATION_STATUSES,
  ACTIVE_TERM_STATUSES,
  assertRegistrationWindow,
  assertTermAllows,
  clearOldOfferedFlags,
  lockCourseLists,
  lockCurrentTerm,
  lockEnrollments,
  lockTerm,
  TERM_TRANSITIONS,
} from "../../utils/termLifecycle";
import {
  announceNotifications,
  notifyRegistrationDecided,
  notifyRegistrationOpened,
} from "../notification/notification.events";
import {
  announceChatChanges,
  enterCourses,
  IChatChange,
  leaveCourses,
} from "./registration.effects";
import { assertTermFeePaid, createTermBill } from "../payment/payment.lifecycle";
import { paymentService } from "../payment/payment.service";

/** Opening registration notifies every student */
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

const STUDENT_VISIBLE_STATUSES: TermStatus[] = [
  TermStatus.REGISTRATION_OPEN,
  TermStatus.IN_PROGRESS,
];

const FULL_ACCESS_ROLES = ["STAFF", "SUPER_ADMIN"];

/** REGISTRATION_OPEN needs dates that students can actually register between */
const assertTermDates = (
  term: Pick<
    ICreateTerm,
    "startDate" | "endDate" | "registrationStart" | "registrationEnd" | "status"
  >,
) => {
  if (term.endDate && new Date(term.endDate) < new Date(term.startDate)) {
    throw AppError.badRequest("End date must be on or after the start date");
  }

  if (
    term.registrationStart &&
    term.registrationEnd &&
    new Date(term.registrationEnd) < new Date(term.registrationStart)
  ) {
    throw AppError.badRequest(
      "Registration end date must be on or after registration start date",
    );
  }

  if (
    term.status === TermStatus.REGISTRATION_OPEN &&
    (!term.registrationStart || !term.registrationEnd)
  ) {
    throw AppError.badRequest(
      "Registration dates are required when status is REGISTRATION_OPEN",
    );
  }
};

const findOtherCurrentTerm = (tx: Prisma.TransactionClient, termId?: string) =>
  tx.academicTerm.findFirst({
    where: {
      isCurrent: true,
      status: { in: ACTIVE_TERM_STATUSES },
      ...(termId && { id: { not: termId } }),
    },
    select: { name: true, academicSession: true },
  });

const claimCurrentTerm = (tx: Prisma.TransactionClient) =>
  tx.academicTerm.updateMany({
    where: { isCurrent: true },
    data: { isCurrent: false },
  });

const createAcademicTerm = async (payload: ICreateTerm) => {
  const { isCurrent: _ignored, ...data } = payload; // follows from the status
  const status = data.status ?? TermStatus.PLANNED;

  if (
    status !== TermStatus.PLANNED &&
    status !== TermStatus.REGISTRATION_OPEN
  ) {
    throw AppError.badRequest(
      "A new term must start as PLANNED or REGISTRATION_OPEN",
    );
  }
  assertTermDates({ ...data, status });

  const notified: string[] = [];
  const created = await prisma.$transaction(async (tx) => {
    await lockCurrentTerm(tx);

    const exists = await tx.academicTerm.findUnique({
      where: {
        year_termNo_academicSession: {
          year: data.year,
          termNo: data.termNo,
          academicSession: data.academicSession,
        },
      },
    });
    if (exists) throw AppError.conflict("Academic term already exists");

    const isCurrent = ACTIVE_TERM_STATUSES.includes(status);
    if (isCurrent) {
      const other = await findOtherCurrentTerm(tx);
      if (other) {
        throw AppError.conflict(
          `${other.name} (${other.academicSession}) is still running. Complete it before opening registration for a new term`,
        );
      }
      await claimCurrentTerm(tx);
    }

    const term = await tx.academicTerm.create({
      data: { ...data, status, isCurrent },
    });
    if (status === TermStatus.REGISTRATION_OPEN) {
      notified.push(...(await notifyRegistrationOpened(tx, term)));
    }
    return term;
  }, TX_OPTIONS);

  await announceNotifications(notified);
  return created;
};

const updateAcademicTerm = async (
  payload: IUpdateTerm,
  termId: string,
  role: UserRole,
) => {
  const notified: string[] = [];
  const updated = await prisma.$transaction(async (tx) => {
    await lockCurrentTerm(tx);
    const existing = await lockTerm(tx, termId, "UPDATE");

    const status = payload.status ?? existing.status;
    const isTransition = status !== existing.status;

    if (isTransition) {
      if (status === TermStatus.COMPLETED) {
        throw AppError.badRequest(
          "Use the complete term action, so that the term's data is cleaned up",
        );
      }
      if (!TERM_TRANSITIONS[existing.status].includes(status)) {
        throw AppError.conflict(
          `A term cannot change from ${existing.status} to ${status}`,
        );
      }
      if (status === TermStatus.CANCELLED && role !== UserRole.SUPER_ADMIN) {
        throw AppError.forbidden("Only a super admin can cancel a term");
      }
      if (status === TermStatus.CANCELLED && existing.resultsPublishedAt) {
        throw AppError.conflict(
          "Results of this term are published, so it cannot be cancelled",
        );
      }
    } else if (
      status === TermStatus.COMPLETED ||
      status === TermStatus.CANCELLED
    ) {
      throw AppError.conflict(
        `A ${status.toLowerCase()} term cannot be changed`,
      );
    }

    // Merge: undefined keeps the stored value, null clears it
    const { isCurrent: _ignored, ...data } = payload; // follows from the status
    assertTermDates({
      startDate: data.startDate ?? existing.startDate,
      endDate: data.endDate === undefined ? existing.endDate : data.endDate,
      registrationStart:
        data.registrationStart === undefined
          ? existing.registrationStart
          : data.registrationStart,
      registrationEnd:
        data.registrationEnd === undefined
          ? existing.registrationEnd
          : data.registrationEnd,
      status,
    });

    // An active term is the current one. Terms from before this rule may be active
    // without being current; saving them makes them current when nothing else is.
    let isCurrent = existing.isCurrent && ACTIVE_TERM_STATUSES.includes(status);
    if (!isCurrent && ACTIVE_TERM_STATUSES.includes(status)) {
      const other = await findOtherCurrentTerm(tx, termId);
      if (other && isTransition) {
        throw AppError.conflict(
          `${other.name} (${other.academicSession}) is still running. Complete it first`,
        );
      }
      if (!other) {
        await claimCurrentTerm(tx);
        isCurrent = true;
      }
    }

    const term = await tx.academicTerm.update({
      where: { id: termId },
      data: { ...data, isCurrent },
    });

    if (isTransition && status === TermStatus.CANCELLED) {
      await releaseCancelledTerm(tx, termId);
    }
    if (isTransition && status === TermStatus.REGISTRATION_OPEN) {
      notified.push(...(await notifyRegistrationOpened(tx, term)));
    }

    return term;
  }, TX_OPTIONS);

  await announceNotifications(notified);
  return updated;
};

/** A cancelled term keeps its data but stops holding courses, rooms and slots */
const releaseCancelledTerm = async (
  tx: Prisma.TransactionClient,
  termId: string,
) => {
  const ofTerm = { offeredCourse: { termId } };

  await tx.classSchedule.updateMany({
    where: ofTerm,
    data: { isActive: false },
  });
  await tx.examSession.updateMany({
    where: { courses: { some: ofTerm } },
    data: { status: ExamScheduleStatus.CANCELLED },
  });

  await clearOldOfferedFlags(tx);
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

  const offeredCourseIds = [
    ...new Set((courses ?? []).map((course) => course.id)),
  ];
  if (!offeredCourseIds.length) {
    throw AppError.badRequest("Select at least one course");
  }

  // ---------- Reads and validation (outside the transaction) ----------

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true, disciplineId: true, status: true },
  });

  if (!student) throw AppError.notFound("Student not found");
  if (student.status === "BLOCKED") {
    throw AppError.forbidden(
      "You are blocked from registering. Contact your discipline office",
    );
  }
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

  assertTermAllows(academicTerm, "REGISTER");
  assertRegistrationWindow(academicTerm);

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

  const canRegisterFor = {
    id: { in: offeredCourseIds },
    termId: academicTermId,
    disciplineId: student.disciplineId,
    academicYear,
    academicTerm: academicRegTerm,
    status: OfferedCourseStatus.OPEN,
  };
  const offeredCourses = await prisma.offeredCourse.findMany({
    where: canRegisterFor,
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
    let joinedChats: IChatChange[] = [];
    const created = await prisma.$transaction(async (tx) => {
      // Registration may have closed since the checks above
      const lockedTerm = await lockTerm(tx, academicTermId, "SHARE");
      assertTermAllows(lockedTerm, "REGISTER");
      assertRegistrationWindow(lockedTerm);
      await lockCourseLists(tx, offeredCourseIds, "SHARE");
      // Staff may have cancelled or changed an offer since the check above
      const stillOffered = await tx.offeredCourse.count({
        where: canRegisterFor,
      });
      if (stillOffered !== offeredCourseIds.length) {
        throw AppError.conflict(
          "The offered courses were just changed. Reload the page and try again",
        );
      }

      // Safe if the enrollment already exists
      await tx.studentTermEnrollment.upsert({
        where: {
          studentId_termId: { studentId: student.id, termId: academicTerm.id },
        },
        create: { studentId: student.id, termId: academicTerm.id },
        update: {},
      });

      const registration = await tx.studentTermRegistration.create({
        data: {
          studentId: student.id,
          academicTermId,
          status: TermRegistrationStatus.PENDING,
          registeredAt: new Date(),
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
              admissionSession: true,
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

      await createTermBill(tx, registration);
      joinedChats = await enterCourses(tx, [registration.id]);
      return registration;
    }, TX_OPTIONS);

    await announceChatChanges(joinedChats);
    return created;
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
    select: { id: true, status: true },
  });

  // Rejected or cancelled: the student is not in these courses
  if (
    registeredTerm &&
    !ACTIVE_REGISTRATION_STATUSES.includes(registeredTerm.status)
  ) {
    return [];
  }

  // Between two terms nobody is registered
  if (!registeredTerm) return [];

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
                section: true,
                status: true,
                type: true,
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
  scope: DisciplineScope,
) => {
  await updateTermRegistrationStatus(registrationId, status, scope);

  return {
    message: `Registration status has been updated to ${status}`,
    status,
  };
};

// const searchableFields = ["name", "studentId"];

/** Earlier registrations were saved without registeredAt */
const withRegisteredAt = <T extends { registeredAt: Date | null; createdAt: Date }>({
  createdAt,
  ...registration
}: T) => ({
  ...registration,
  registeredAt: registration.registeredAt ?? createdAt,
});

const getAllTermRegistrations = async (
  query: ITermRegistrationQuery,
  scope: DisciplineScope,
) => {
  const { searchTerm, name, studentId, academicYear, academicTerm, status } =
    query;
  // Staff always get their own discipline; the super admin can pick one
  const disciplineId = scope ?? query.disciplineId;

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

  const [rows, total] = await Promise.all([
    prisma.studentTermRegistration.findMany({
      where: whereConditions,
      skip,
      take: limit,
      orderBy: { [sortBy || "createdAt"]: sortOrder || "desc" },
      select: {
        id: true,
        academicRegTerm: true,
        academicYear: true,
        registeredAt: true,
        createdAt: true,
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

  const data = rows.map(withRegisteredAt);

  const payments = await paymentService.getPaymentsOfRegistrations(
    data.map(({ id }) => id),
  );

  return {
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    // null = registered before payments were switched on
    data: payments
      ? data.map((registration) => ({
          ...registration,
          payment: payments.get(registration.id) ?? null,
        }))
      : data,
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
      createdAt: true,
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

  return withRegisteredAt(result);
};

const updateTermRegistrationStatus = async (
  ids: string | string[],
  status: TermRegistrationStatus,
  scope: DisciplineScope,
) => {
  const uniqueIds = [...new Set(Array.isArray(ids) ? ids : [ids])];

  if (uniqueIds.length === 0) {
    throw AppError.badRequest("No registration ids provided");
  }

  if (!Object.values(TermRegistrationStatus).includes(status)) {
    throw AppError.badRequest("Invalid registration status");
  }

  const notified: string[] = [];
  let chatChanges: IChatChange[] = [];
  const result = await prisma.$transaction(
    async (tx) => {
      const found = await tx.studentTermRegistration.findMany({
        where: { id: { in: uniqueIds } },
        select: {
          id: true,
          studentId: true,
          academicTermId: true,
          student: { select: { disciplineId: true } },
          courses: { select: { offeredCourseId: true } },
        },
      });
      if (found.length === 0) {
        throw AppError.notFound("Term registration not found");
      }
      for (const { student } of found) {
        assertInScope(scope, student.disciplineId, "registrations");
      }

      // Lock first, then judge what is stored now
      const enrollmentIds: string[] = [];
      const termIds = [...new Set(found.map((r) => r.academicTermId))].sort();
      const terms: AcademicTerm[] = [];
      for (const termId of termIds) {
        const term = await lockTerm(tx, termId, "SHARE");
        assertTermAllows(term, "APPROVE_REGISTRATION");
        terms.push(term);

        const enrollments = await tx.studentTermEnrollment.findMany({
          where: {
            termId,
            studentId: {
              in: found
                .filter((r) => r.academicTermId === termId)
                .map((r) => r.studentId),
            },
          },
          select: { id: true },
        });
        enrollmentIds.push(...enrollments.map((e) => e.id));
      }
      await lockEnrollments(tx, enrollmentIds);
      await lockCourseLists(
        tx,
        [
          ...new Set(
            found.flatMap((r) => r.courses.map((c) => c.offeredCourseId)),
          ),
        ],
        "SHARE",
      );

      const reviewed = await tx.studentTermEnrollment.count({
        where: {
          id: { in: enrollmentIds },
          OR: [
            { reviewStatus: "APPROVED" },
            { resultPublishedAt: { not: null } },
          ],
        },
      });
      if (reviewed > 0) {
        throw AppError.conflict(
          `Results of ${reviewed} selected student(s) are already approved, so their registration cannot change`,
        );
      }

      const registrations = await tx.studentTermRegistration.findMany({
        where: { id: { in: found.map((r) => r.id) } },
        select: { id: true, status: true },
      });
      const changing = registrations.filter((r) => r.status !== status);

      const invalid = changing.filter(
        (r) => !allowedStatusTransitions[r.status].includes(status),
      );
      if (invalid.length > 0) {
        throw AppError.badRequest(
          `${invalid.length} registration(s) cannot change from ${[
            ...new Set(invalid.map((r) => r.status)),
          ].join(" / ")} to ${status}`,
        );
      }

      if (status === TermRegistrationStatus.APPROVED) {
        await assertTermFeePaid(
          tx,
          changing.map((r) => r.id),
        );
      }

      const { count } = await tx.studentTermRegistration.updateMany({
        where: { id: { in: changing.map((r) => r.id) } },
        data: {
          status,
          approvedAt:
            status === TermRegistrationStatus.APPROVED ? new Date() : null,
        },
      });

      const updateCourses = ACTIVE_REGISTRATION_STATUSES.includes(status)
        ? enterCourses
        : leaveCourses;
      chatChanges = await updateCourses(
        tx,
        changing.map((r) => r.id),
      );

      // Only those that really changed: approving twice is no news
      const changedIds = new Set(changing.map((r) => r.id));
      for (const term of terms) {
        const studentIds = found
          .filter((r) => r.academicTermId === term.id && changedIds.has(r.id))
          .map((r) => r.studentId);
        notified.push(
          ...(await notifyRegistrationDecided(tx, term, studentIds, status)),
        );
      }

      const foundIds = new Set(found.map((r) => r.id));
      return {
        status,
        updatedCount: count,
        notFoundIds: uniqueIds.filter((id) => !foundIds.has(id)),
      };
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  await announceNotifications(notified);
  await announceChatChanges(chatChanges);
  return result;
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
