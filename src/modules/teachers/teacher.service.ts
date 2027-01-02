import {
  AssessmentType,
  AssignmentStatus,
  AttendanceStatus,
  DesignationType,
  EmploymentStatus,
  Prisma,
  UserStatus,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { ITeacherStudentQuery } from "./teacher.interface";

import { calcAttendance } from "../result/result.service";
import { resolveSection } from "../../utils/assessmentSection";
import { ON_COURSE_LIST } from "../../utils/termLifecycle";
import {
  announceNotifications,
  notifyAssessment,
} from "../notification/notification.events";
import { generateOfficialsId } from "../../utils/generateStaffId";
import { sendCredentialsEmail } from "../../utils/sendCredentialsEmail";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";

import {
  ICreateCourseAssessment,
  ICreateTeacher,
  ITeacherQuery,
} from "./teacher.interface";

const teacherSearchableFields: (keyof Prisma.TeacherWhereInput)[] = [
  "employeeOId",
  "officeLocation",
];

const createTeacher = async (payload: ICreateTeacher) => {
  const {
    userId,
    fatherName,
    motherName,
    district,
    upazilla,
    disciplineId,
    address,
    dateOfBirth,
    designation,
    schoolId,
    joiningDate,
    officeLocation,
    initialPassword,
  } = payload;

  // 1. Validate user
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      uid: true,
      role: true,
      status: true,
      email: true,
      name: true,
      phone: true,
      passwordHash: true,
    },
  });

  if (!user) {
    throw AppError.notFound("User not found");
  }

  if (user.role !== "TEACHER") {
    throw AppError.badRequest("Selected user does not have the TEACHER role");
  }

  if (user.status !== "ACTIVE") {
    throw AppError.badRequest(
      "User must be active before creating a teacher profile",
    );
  }

  // 2. Check whether teacher profile already exists
  const existingTeacher = await prisma.teacher.findUnique({
    where: { userId },
  });

  if (existingTeacher) {
    throw AppError.conflict("Teacher profile already exists for this user");
  }

  // 3. Validate school
  const school = await prisma.school.findUnique({
    where: { id: schoolId },
    select: {
      id: true,
      name: true,
    },
  });

  if (!school) {
    throw AppError.notFound("School not found");
  }

  // 4. Validate discipline and school relationship
  const discipline = await prisma.discipline.findFirst({
    where: {
      id: disciplineId,
      schoolId,
    },
    select: {
      id: true,
      name: true,
      schoolId: true,
    },
  });

  if (!discipline) {
    throw AppError.badRequest(
      "Selected discipline does not belong to the selected school",
    );
  }

  // 5. Validate dates
  const dob = new Date(dateOfBirth);

  if (Number.isNaN(dob.getTime())) {
    throw AppError.badRequest("Invalid date of birth");
  }

  const joining = joiningDate ? new Date(joiningDate) : undefined;

  if (joining && Number.isNaN(joining.getTime())) {
    throw AppError.badRequest("Invalid joining date");
  }

  if (joining && joining < dob) {
    throw AppError.badRequest(
      "Joining date cannot be earlier than date of birth",
    );
  }

  // 6. Generate the employee ID, create teacher and update user UID
  const result = await prisma.$transaction(async (tx) => {
    const employeeId = await generateOfficialsId(tx, joining ?? new Date());

    const newTeacher = await tx.teacher.create({
      data: {
        userId,
        employeeOId: employeeId,

        fatherName,
        motherName,

        district,
        upazilla,
        address: address ?? null,

        designation: designation ?? null,

        dateOfBirth: dob,
        joiningDate: joining ?? null,

        schoolId,
        disciplineId,

        officeLocation: officeLocation ?? null,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: {
        uid: employeeId,
      },
    });

    return tx.teacher.findUniqueOrThrow({
      where: {
        id: newTeacher.id,
      },
      include: {
        user: { omit: { passwordHash: true } },
        school: true,
        discipline: true,
      },
    });
  });

  const emailSent = await sendCredentialsEmail(
    "Teacher",
    result.employeeOId,
    user,
    initialPassword,
  );

  return { ...result, emailSent };
};

const getAllTeacher = async (
  query: ITeacherQuery,
  disciplineId?: string, // set = only this discipline
) => {
  const { searchTerm, name, designation, school, discipline, status } = query;

  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(query);

  const andConditions: Prisma.TeacherWhereInput[] = [];

  // Only include teachers whose associated users are active.
  andConditions.push({
    user: {
      is: {
        status: UserStatus.ACTIVE,
      },
    },
  });

  if (disciplineId) {
    andConditions.push({ disciplineId });
  }

  // Global search
  if (searchTerm) {
    andConditions.push({
      OR: [
        ...teacherSearchableFields.map((field) => ({
          [field]: {
            contains: searchTerm,
            mode: "insensitive" as const,
          },
        })),

        // Search user name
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

        // Search school name
        {
          school: {
            is: {
              name: {
                contains: searchTerm,
                mode: "insensitive",
              },
            },
          },
        },

        // Search discipline name and code
        {
          discipline: {
            is: {
              OR: [
                {
                  name: {
                    contains: searchTerm,
                    mode: "insensitive",
                  },
                },
                {
                  code: {
                    contains: searchTerm,
                    mode: "insensitive",
                  },
                },
              ],
            },
          },
        },
      ],
    });
  }

  // Filter by teacher name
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

  // Filter by designation (Prisma enum)
  if (designation) {
    andConditions.push({
      designation: designation as DesignationType,
    });
  }

  // Filter by school name
  if (school) {
    andConditions.push({
      school: {
        is: {
          name: {
            contains: school,
            mode: "insensitive",
          },
        },
      },
    });
  }

  // Filter by discipline name
  if (discipline) {
    andConditions.push({
      discipline: {
        is: {
          name: {
            contains: discipline,
            mode: "insensitive",
          },
        },
      },
    });
  }

  // Filter by teacher employment status
  if (status) {
    andConditions.push({
      employmentStatus: status as EmploymentStatus,
    });
  }

  const whereConditions: Prisma.TeacherWhereInput = {
    AND: andConditions,
  };

  const [teachers, total] = await Promise.all([
    prisma.teacher.findMany({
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
          },
        },
        school: {
          select: {
            name: true,
            code: true,
          },
        },
        discipline: {
          select: {
            name: true,
            code: true,
          },
        },
      },
    }),

    prisma.teacher.count({
      where: whereConditions,
    }),
  ]);

  return {
    data: teachers,
    meta: buildPaginationMeta(total, { page, limit }),
  };
};

const getTeacherProfile = async (teacherId: string) => {
  const teacher = await prisma.teacher.findFirst({
    where: {
      id: teacherId,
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
      school: {
        select: {
          name: true,
        },
      },
    },
    omit: {
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!teacher) throw AppError.notFound("Teacher not found");

  return teacher;
};

const getAssignedCourses = async (teacherId: string) => {
  const teacher = await prisma.teacher.findUnique({
    where: {
      id: teacherId,
    },
  });

  if (!teacher) {
    throw AppError.notFound("Teacher not found");
  }

  const assignedCourses = await prisma.offeredCourseInstructor.findMany({
    where: {
      teacherId: teacher.id,
    },
    select: {
      offeredCourse: {
        select: {
          id: true,
          status: true,
          isCompulsory: true,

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
          chatGroup: true,
          discipline: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },

          term: {
            select: {
              id: true,
              name: true,
              year: true,
              academicSession: true,
              isCurrent: true,
            },
          },
          assessmentComponents: {
            select: {
              offeredCourse: {
                select: {
                  id: true,
                  course: {
                    select: {
                      id: true,
                      title: true,
                    },
                  },
                },
              },
              name: true,
              maxMarks: true,
              section: true,
              type: true,
              status: true,
            },
          },

          classSchedules: {
            select: {
              day: true,
              startTime: true,
              endTime: true,
              classroom: {
                select: {
                  floorNo: true,
                  roomNo: true,
                  title: true,
                  academicBuilding: {
                    select: {
                      name: true,
                      location: true,
                    },
                  },
                },
              },
            },
          },
          _count: {
            select: {
              studentRegistrations: { where: ON_COURSE_LIST },
            },
          },
        },
      },
    },
  });

  return assignedCourses.map((item) => ({
    ...item.offeredCourse,
    enrolledStudentsCount: item.offeredCourse._count.studentRegistrations,
    _count: undefined,
  }));
};

const createCourseAssessment = async (
  offerCourseId: string,
  teacherId: string,
  payload: ICreateCourseAssessment,
) => {
  // 1. Sectional types need a section, exempt types must not have one
  const section = resolveSection(payload.type, payload.section);

  const notified: string[] = [];
  const newCA = await prisma.$transaction(
    async (tx) => {
      // 2. Check offered course
      const offeredCourse = await tx.offeredCourse.findUnique({
        where: {
          id: offerCourseId,
        },
        select: {
          id: true,
        },
      });

      if (!offeredCourse) {
        throw AppError.notFound("This course is not offered");
      }

      const assignment = await tx.offeredCourseInstructor.findUnique({
        where: {
          offeredCourseId_teacherId: {
            offeredCourseId: offerCourseId,
            teacherId,
          },
        },
        select: { id: true },
      });

      if (!assignment) {
        throw AppError.forbidden("You are not assigned to this offered course");
      }

      // 3. Create assessment component
      const created = await tx.courseAssessmentComponent.create({
        data: {
          name: payload.name,
          offeredCourseId: offeredCourse.id,
          createdById: teacherId,
          type: payload.type,
          maxMarks: payload.maxMarks,
          section,
          isRequired: payload.isRequired,
          displayOrder: payload.displayOrder,
          status: payload.status ?? AssignmentStatus.PLANNED,
        },
      });

      notified.push(...(await notifyAssessment(tx, created, "CREATED")));
      return created;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );

  await announceNotifications(notified);
  return newCA;
};

const getAssignCourseData = async (
  offerCourseId: string,
  teacherId: string,
) => {
  const teacher = await prisma.teacher.findFirst({
    where: {
      id: teacherId,
    },
  });

  if (!teacher) throw AppError.notFound("Teacher not found");

  const offeredCourse = await prisma.offeredCourse.findFirst({
    where: {
      id: offerCourseId,
      instructors: { some: { teacherId } },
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
          discipline: {
            select: {
              name: true,
              code: true,
              id: true,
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
      assessmentComponents: {
        select: {
          id: true,
          name: true,
          maxMarks: true,
          section: true,
          type: true,
          status: true,
        },
      },

      studentRegistrations: {
        where: ON_COURSE_LIST,
        select: {
          registration: {
            select: {
              student: {
                select: {
                  id: true,
                  user: {
                    select: {
                      id: true,
                      name: true,
                      uid: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      chatGroup: true,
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

interface ICourseAttendance {
  totalClasses: number;
  totalPresent: number;
  percentage: number | null;
}

/** Key: `${studentId}:${offeredCourseId}`. Counts like the attendance mark does */
const getAttendanceByCourse = async (
  studentIds: string[],
  offeredCourseIds: string[],
) => {
  const records = await prisma.studentAttendance.findMany({
    where: {
      studentId: { in: studentIds },
      status: { in: [AttendanceStatus.PRESENT, AttendanceStatus.ABSENT] },
      classSession: {
        classSchedule: { offeredCourseId: { in: offeredCourseIds } },
      },
    },
    select: {
      studentId: true,
      status: true,
      classSession: {
        select: { classSchedule: { select: { offeredCourseId: true } } },
      },
    },
  });

  const counts = new Map<string, { attended: number; counted: number }>();
  for (const { studentId, status, classSession } of records) {
    const key = `${studentId}:${classSession.classSchedule.offeredCourseId}`;
    const count = counts.get(key) ?? { attended: 0, counted: 0 };
    count.counted++;
    if (status === AttendanceStatus.PRESENT) count.attended++;
    counts.set(key, count);
  }

  return new Map<string, ICourseAttendance>(
    [...counts].map(([key, { attended, counted }]) => [
      key,
      {
        totalClasses: counted,
        totalPresent: attended,
        percentage: calcAttendance(attended, counted).percentage,
      },
    ]),
  );
};

// Get all unique students enrolled in a teacher's assigned courses

const getTeacherAssignedStudents = async (
  teacherId: string,
  query: ITeacherStudentQuery,
) => {
  const { page, limit, skip } = calculatePagination(query);

  // Validate teacher
  const teacher = await prisma.teacher.findUnique({
    where: { id: teacherId },
    select: { id: true },
  });

  if (!teacher) {
    throw AppError.notFound("Teacher not found");
  }

  // Get assigned courses
  const assignedCourses = await prisma.offeredCourse.findMany({
    where: {
      instructors: {
        some: { teacherId: teacher.id },
      },
      ...(query.courseId && {
        id: query.courseId,
      }),
    },
    select: {
      id: true,
      course: {
        select: {
          id: true,
          courseCode: true,
          title: true,
          credit: true,
        },
      },
      discipline: {
        select: {
          id: true,
          name: true,
          code: true,
        },
      },
      term: {
        select: {
          id: true,
          name: true,
          academicSession: true,
        },
      },
      studentRegistrations: {
        where: ON_COURSE_LIST,
        select: {
          registration: {
            select: {
              student: {
                include: {
                  user: {
                    select: {
                      id: true,
                      uid: true,
                      name: true,
                      email: true,
                      phone: true,
                      profileImage: true,
                      status: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  // Collect unique students
  const studentMap = new Map<
    string,
    {
      student: any;
      courses: any[];
    }
  >();

  for (const offeredCourse of assignedCourses) {
    for (const item of offeredCourse.studentRegistrations) {
      const student = item.registration.student;

      if (!student) continue;

      const courseInfo = {
        offeredCourseId: offeredCourse.id,
        course: offeredCourse.course,
        discipline: offeredCourse.discipline,
        term: offeredCourse.term,
      };

      const existing = studentMap.get(student.id);

      if (existing) {
        existing.courses.push(courseInfo);
      } else {
        studentMap.set(student.id, {
          student,
          courses: [courseInfo],
        });
      }
    }
  }

  // Convert to array
  const allStudents = Array.from(studentMap.values()).map(
    ({ student, courses }) => ({
      id: student.id,
      user: student.user,
      courses,
      totalAssignedCourses: courses.length,
    }),
  );

  // Sort by student name
  allStudents.sort((a, b) =>
    (a.user?.name ?? "").localeCompare(b.user?.name ?? ""),
  );

  // Pagination
  const total = allStudents.length;
  const students = allStudents.slice(skip, skip + limit);

  // Attendance and CGPA, only for the students of this page
  const studentIds = students.map((student) => student.id);
  const [attendance, profiles] = await Promise.all([
    getAttendanceByCourse(
      studentIds,
      assignedCourses.map((course) => course.id),
    ),
    prisma.studentAcademicProfile.findMany({
      where: { studentId: { in: studentIds } },
      select: { studentId: true, cumulativeGpa: true },
    }),
  ]);
  const cgpaOf = new Map(
    profiles.map((p) => [p.studentId, p.cumulativeGpa.toNumber()]),
  );

  return {
    data: students.map((student) => ({
      ...student,
      // null until the first result is published
      cumulativeGpa: cgpaOf.get(student.id) ?? null,
      courses: student.courses.map((course) => ({
        ...course,
        attendance: attendance.get(
          `${student.id}:${course.offeredCourseId}`,
        ) ?? {
          totalClasses: 0,
          totalPresent: 0,
          percentage: null, // no class has been held yet
        },
      })),
    })),
    meta: buildPaginationMeta(total, { page, limit }),
  };
};

export const TeacherService = {
  createTeacher,
  getAllTeacher,
  getTeacherProfile,
  getAssignedCourses,
  createCourseAssessment,
  getAssignCourseData,
  getTeacherAssignedStudents,
};
