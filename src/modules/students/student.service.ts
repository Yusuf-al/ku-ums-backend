import {
  Prisma,
  ProfileStatus,
  UserRole,
  UserStatus,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { assertInScope, DisciplineScope } from "../../utils/disciplineScope";
import { prisma } from "../../lib/prisma";

import { ACTIVE_REGISTRATION_STATUSES } from "../../utils/termLifecycle";
import { generateStudentId } from "../../utils/generateStudentId";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import {
  IStudentProfile,
  IStudentQuery,
  IUpdateStudentStatus,
} from "./student.interface";
import { sendCredentialsEmail } from "../../utils/sendCredentialsEmail";

const studentSearchableFields: (keyof Prisma.StudentWhereInput)[] = [
  "studentId",
  "district",
  "upazilla",
  "admissionSession",
];

const createStudent = async (payload: IStudentProfile) => {
  const {
    fatherName,
    motherName,
    district,
    upazilla,
    discipline,
    address,
    dateOfBirth,
    pastAcademicProfile,
    admissionDate,
    admissionSession,
    userId,
    initialPassword,
  } = payload;

  const user = await prisma.user.findFirst({
    where: {
      id: userId,
    },
    select: {
      email: true,
      phone: true,
      name: true,
      passwordHash: true,
    },
  });

  if (!user) throw AppError.notFound("User not found");

  const newStudent = await prisma.$transaction(async (tx) => {
    const studentId = await generateStudentId(tx, discipline, admissionSession);

    // 1. Create student profile
    const newStudent = await tx.student.create({
      data: {
        userId,
        studentId,
        fatherName,
        motherName,
        district,
        disciplineId: discipline,
        upazilla,
        address: address ?? null,
        dateOfBirth,
        admissionDate,
        admissionSession,
      },
    });

    // 2. Update user's UID regardless of academic records
    await tx.user.update({
      where: {
        id: userId,
      },
      data: {
        uid: studentId,
      },
    });

    // 3. Create previous academic records if provided
    if (pastAcademicProfile?.length) {
      await tx.studentPastAcademicProfile.createMany({
        data: pastAcademicProfile.map((profile) => ({
          studentId: newStudent.id,
          examName: profile.examName,
          passingYear: profile.passingYear,
          board: profile.board ?? null,
          gpa: profile.gpa,
        })),
      });
    }

    // 4. Return student with related data
    return tx.student.findUniqueOrThrow({
      where: {
        id: newStudent.id,
      },
      include: {
        pastAcademicProfile: true,
        discipline: true,
      },
    });
  });

  const emailSent = await sendCredentialsEmail(
    "Student",
    newStudent.studentId,
    user,
    initialPassword,
  );

  return { ...newStudent, emailSent };
};

const getAllStudent = async (query: IStudentQuery, userId: string) => {
  const {
    searchTerm,
    name,
    studentId,
    district,
    upazilla,
    discipline,
    status,
    academicYear,
    academicTerm,
    admissionSession,
  } = query;

  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(query);

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      id: true,
      role: true,

      staffProfile: {
        select: {
          disciplineId: true,
        },
      },

      teacher: {
        select: {
          disciplineId: true,
        },
      },
    },
  });

  if (!user) {
    throw AppError.notFound("User not found");
  }

  let disciplineId: string | undefined;

  if (user.role === UserRole.STAFF) {
    disciplineId = user.staffProfile?.disciplineId;

    if (!disciplineId) {
      throw AppError.forbidden(
        "Your staff account is not assigned to any discipline",
      );
    }
  }

  if (user.role === UserRole.TEACHER) {
    disciplineId = user.teacher?.disciplineId;

    if (!disciplineId) {
      throw AppError.forbidden(
        "Your teacher account is not assigned to any discipline",
      );
    }
  }

  const andConditions: Prisma.StudentWhereInput[] = [];

  // Only active user accounts
  andConditions.push({
    user: {
      is: {
        status: UserStatus.ACTIVE,
      },
    },
  });

  // Mandatory discipline restriction for staff/teachers
  if (disciplineId) {
    andConditions.push({
      disciplineId,
    });
  } else if (discipline) {
    // Admin can filter by discipline name or ID
    andConditions.push({
      discipline: {
        is: {
          OR: [
            {
              id: discipline,
            },
            {
              name: {
                contains: discipline,
                mode: "insensitive",
              },
            },
          ],
        },
      },
    });
  }

  if (searchTerm) {
    andConditions.push({
      OR: [
        ...studentSearchableFields.map((field) => ({
          [field]: {
            contains: searchTerm,
            mode: "insensitive" as const,
          },
        })),

        {
          user: {
            is: {
              name: {
                contains: searchTerm,
                mode: "insensitive",
              },
            },
          },
        },

        {
          discipline: {
            is: {
              name: {
                contains: searchTerm,
                mode: "insensitive",
              },
            },
          },
        },

        {
          discipline: {
            is: {
              code: {
                contains: searchTerm,
                mode: "insensitive",
              },
            },
          },
        },
      ],
    });
  }

  if (name) {
    andConditions.push({
      user: {
        is: {
          name: {
            contains: name,
            mode: "insensitive",
          },
        },
      },
    });
  }

  if (academicTerm) {
    const matches = { contains: academicTerm, mode: "insensitive" as const };
    // Completed terms keep it on the enrollment
    andConditions.push({
      OR: [
        { termRegistrations: { some: { academicRegTerm: matches } } },
        { termEnrollments: { some: { academicTerm: matches } } },
      ],
    });
  }

  if (academicYear) {
    const matches = { contains: academicYear, mode: "insensitive" as const };
    // Completed terms keep it on the enrollment
    andConditions.push({
      OR: [
        { termRegistrations: { some: { academicYear: matches } } },
        { termEnrollments: { some: { academicYear: matches } } },
      ],
    });
  }

  if (studentId) {
    andConditions.push({
      studentId: {
        contains: studentId,
        mode: "insensitive",
      },
    });
  }

  if (district) {
    andConditions.push({
      district: {
        contains: district,
        mode: "insensitive",
      },
    });
  }

  if (upazilla) {
    andConditions.push({
      upazilla: {
        contains: upazilla,
        mode: "insensitive",
      },
    });
  }

  if (admissionSession) {
    andConditions.push({
      admissionSession: {
        contains: admissionSession,
        mode: "insensitive",
      },
    });
  }

  if (status) {
    andConditions.push({
      status: status as ProfileStatus,
    });
  }

  const whereConditions: Prisma.StudentWhereInput = {
    AND: andConditions,
  };

  const [students, total] = await Promise.all([
    prisma.student.findMany({
      where: whereConditions,
      skip,
      take: limit,

      orderBy: {
        [sortBy]: sortOrder,
      },

      include: {
        user: {
          select: {
            name: true,
            email: true,
            status: true,
            phone: true,
            profileImage: true,
          },
        },
        // Newest term. Unlike registrations, enrollments stay after a term
        termEnrollments: {
          orderBy: { term: { startDate: "desc" } },
          take: 1,
          select: { term: { select: { academicSession: true } } },
        },

        discipline: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    }),

    prisma.student.count({
      where: whereConditions,
    }),
  ]);

  return {
    data: students,
    meta: buildPaginationMeta(total, {
      page,
      limit,
    }),
  };
};

const getStudentProfile = async (userId: string) => {
  const student = await prisma.student.findFirst({
    where: {
      id: userId,
    },
    include: {
      user: {
        select: {
          name: true,
          email: true,
          phone: true,
          isEmailVerified: true,
          isPhoneVerified: true,
          profileImage: true,
        },
      },
      discipline: {
        select: {
          name: true,
          code: true,
        },
      },
      attendances: {
        select: {
          status: true,
          classSession: {
            select: {
              classSchedule: {
                select: {
                  offeredCourse: {
                    select: {
                      course: {
                        select: {
                          title: true,
                        },
                      },
                    },
                  },
                  day: true,
                  startTime: true,
                  endTime: true,
                },
              },
            },
          },
        },
      },
      pastAcademicProfile: {
        select: {
          examName: true,
          passingYear: true,
          gpa: true,
        },
      },
    },
    omit: {
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!student) throw AppError.notFound("Student not found");

  return student;
};

const myAssessments = async (studentId: string) => {
  const student = await prisma.student.findUnique({
    where: {
      id: studentId,
    },
    select: {
      id: true,
    },
  });

  if (!student) {
    throw AppError.notFound("Student not found");
  }

  // Get all registered offered course IDs
  const registrations = await prisma.studentTermRegistration.findMany({
    where: {
      studentId: student.id,
      status: { in: ACTIVE_REGISTRATION_STATUSES },
    },
    select: {
      courses: {
        select: {
          offeredCourse: {
            select: {
              id: true,
            },
          },
        },
      },
    },
  });

  // Extract unique offered course IDs
  const offeredCourseIds = [
    ...new Set(
      registrations.flatMap((registration) =>
        registration.courses.map((course) => course.offeredCourse.id),
      ),
    ),
  ];

  if (!offeredCourseIds.length) {
    return [];
  }

  // Get assessments for registered courses
  const assessments = await prisma.courseAssessmentComponent.findMany({
    where: {
      offeredCourseId: {
        in: offeredCourseIds,
      },
    },

    include: {
      quiz: {
        select: {
          id: true,
          startAt: true,
          endAt: true,
          status: true,
          _count: { select: { attempts: { where: { studentId } } } },
        },
      },
      offeredCourse: {
        select: {
          id: true,
          course: {
            select: {
              courseCode: true,
              title: true,
            },
          },
        },
      },
    },
    orderBy: {
      displayOrder: "asc",
    },
  });

  // Nothing of a quiz is shown before the teacher publishes it
  return assessments.map(({ quiz, ...assessment }) => {
    if (!quiz || quiz.status === "DRAFT") return { ...assessment, quiz: null };

    const { _count, ...quizData } = quiz;
    return {
      ...assessment,
      quiz: {
        ...quizData,
        // The correct answers are shown only once nobody can take the quiz
        canSeeAnswers: quiz.status === "CLOSED" && _count.attempts > 0,
      },
    };
  });
};

/** Block an active student, or undo it. Archived and inactive ones stay as they are */
const updateStudentStatus = async (
  id: string,
  { status }: IUpdateStudentStatus,
  scope: DisciplineScope,
) => {
  const student = await prisma.student.findUnique({
    where: { id },
    select: { disciplineId: true },
  });
  if (!student) throw AppError.notFound("Student not found");
  assertInScope(scope, student.disciplineId, "students");

  const isBlocking = status === ProfileStatus.BLOCKED;
  const { count } = await prisma.student.updateMany({
    where: {
      id,
      status: isBlocking ? ProfileStatus.ACTIVE : ProfileStatus.BLOCKED,
    },
    data: { status },
  });
  if (count === 0) {
    throw AppError.conflict(
      isBlocking
        ? "Only an active student can be blocked"
        : "This student is not blocked",
    );
  }

  return { id, status };
};

export const StudentService = {
  updateStudentStatus,
  createStudent,
  getAllStudent,
  getStudentProfile,
  myAssessments,
};
