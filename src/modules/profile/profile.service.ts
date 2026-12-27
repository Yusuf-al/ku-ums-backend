import {
  OfferedCourseStatus,
  Prisma,
  TermStatus,
  UserRole,
  UserStatus,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import { IProfileViewer } from "../../utils/profileAccess";
import { TermResultService } from "../termResult/termResult.service";
import {
  diffProfile,
  findOwner,
  lockUser,
  saveChanges,
} from "./profile.changes";
import { IStaffQuery, ProfileValues } from "./profile.interface";
import { getOpenRequest } from "./profileChangeRequest.service";

const accountSelect = {
  name: true,
  email: true,
  phone: true,
  status: true,
  isEmailVerified: true,
  isPhoneVerified: true,
  profileImage: true,
} satisfies Prisma.UserSelect;

const nameAndCode = { select: { id: true, name: true, code: true } } as const;

/** Only the owner and the staff who handle it need to see an open request */
const openRequestFor = (viewer: IProfileViewer, userId: string) =>
  viewer.id === userId || viewer.role === UserRole.STAFF
    ? getOpenRequest(userId)
    : null;

const getStudentProfile = async (viewer: IProfileViewer, id: string) => {
  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      user: { select: accountSelect },
      discipline: nameAndCode,
      pastAcademicProfile: {
        select: { examName: true, passingYear: true, gpa: true, board: true },
        orderBy: { passingYear: "asc" },
      },
    },
    omit: { createdAt: true, updatedAt: true },
  });
  if (!student) throw AppError.notFound("Student not found");

  const [resultCard, openRequest] = await Promise.all([
    TermResultService.getResultCard(id),
    openRequestFor(viewer, student.userId),
  ]);

  return {
    ...student,
    resultCard,
    completedCredits: resultCard.totalCreditsEarned,
    completedCourses: resultCard.terms.flatMap(({ term, courses }) =>
      courses
        .filter((course) => course.creditsEarned > 0)
        .map((course) => ({ ...course, termName: term.name })),
    ),
    openRequest,
  };
};

/** Classes the teacher has now; finished and cancelled ones are left out */
const getCurrentCourses = async (teacherId: string) => {
  const assignments = await prisma.offeredCourseInstructor.findMany({
    where: {
      teacherId,
      offeredCourse: {
        status: {
          notIn: [OfferedCourseStatus.COMPLETED, OfferedCourseStatus.CANCELLED],
        },
        term: {
          status: { notIn: [TermStatus.COMPLETED, TermStatus.CANCELLED] },
        },
      },
    },
    orderBy: { offeredCourse: { course: { courseCode: "asc" } } },
    select: {
      isLeadInstructor: true,
      offeredCourse: {
        select: {
          id: true,
          status: true,
          academicYear: true,
          academicTerm: true,
          course: { select: { courseCode: true, title: true, credit: true } },
          discipline: nameAndCode,
          term: { select: { id: true, name: true, academicSession: true } },
          classSchedules: {
            where: { isActive: true },
            orderBy: [{ day: "asc" }, { startTime: "asc" }],
            select: {
              id: true,
              day: true,
              startTime: true,
              endTime: true,
              classroom: { select: { roomNo: true, title: true } },
            },
          },
        },
      },
    },
  });

  return assignments.map(({ isLeadInstructor, offeredCourse }) => ({
    ...offeredCourse,
    isLeadInstructor,
  }));
};

const getTeacherProfile = async (viewer: IProfileViewer, id: string) => {
  const teacher = await prisma.teacher.findUnique({
    where: { id },
    include: {
      user: { select: accountSelect },
      discipline: nameAndCode,
      school: nameAndCode,
    },
    omit: { createdAt: true, updatedAt: true },
  });
  if (!teacher) throw AppError.notFound("Teacher not found");

  const [assignedCourses, openRequest] = await Promise.all([
    getCurrentCourses(id),
    openRequestFor(viewer, teacher.userId),
  ]);

  return { ...teacher, assignedCourses, openRequest };
};

const getStaffProfile = async (id: string) => {
  const staff = await prisma.staffProfile.findUnique({
    where: { id },
    include: {
      user: { select: accountSelect },
      discipline: nameAndCode,
      school: nameAndCode,
    },
    omit: { createdAt: true, updatedAt: true },
  });
  if (!staff) throw AppError.notFound("Staff not found");

  return staff;
};

const getAdminProfile = async (userId: string) =>
  prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      uid: true,
      role: true,
      createdAt: true,
      ...accountSelect,
    },
  });

/** SUPER_ADMIN: every staff member */
const getAllStaff = async (query: IStaffQuery) => {
  const { page, limit, skip } = calculatePagination(query);
  const status = Object.values(UserStatus).find((s) => s === query.status);
  const search = query.searchTerm?.trim();
  const contains = { contains: search ?? "", mode: "insensitive" as const };

  const where: Prisma.StaffProfileWhereInput = {
    ...(status && { user: { status } }),
    ...(search && {
      OR: [
        { employeeNumber: contains },
        { jobTitle: contains },
        { user: { name: contains } },
        { user: { email: contains } },
        { discipline: { name: contains } },
        { school: { name: contains } },
      ],
    }),
  };

  const [staff, total, byStatus] = await Promise.all([
    prisma.staffProfile.findMany({
      where,
      skip,
      take: limit,
      orderBy: { employeeNumber: "asc" },
      select: {
        id: true,
        employeeNumber: true,
        jobTitle: true,
        employmentStatus: true,
        user: { select: accountSelect },
        discipline: nameAndCode,
        school: nameAndCode,
      },
    }),
    prisma.staffProfile.count({ where }),
    prisma.user.groupBy({
      by: ["status"],
      where: { staffProfile: { isNot: null } },
      _count: { _all: true },
    }),
  ]);

  return {
    data: staff,
    meta: buildPaginationMeta(total, { page, limit }),
    // All staff, whatever the filters are
    countByStatus: Object.fromEntries(
      byStatus.map((row) => [row.status, row._count._all]),
    ),
  };
};

/** The super admin, or the staff member. The schema per role limits the fields. */
const updateStaff = async (id: string, changes: ProfileValues) => {
  const { userId } = await getStaffProfile(id);

  await prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const owner = await findOwner(tx, userId);
    await saveChanges(tx, owner, diffProfile(owner, changes));
  });

  return getStaffProfile(id);
};

export const profileService = {
  getStudentProfile,
  getTeacherProfile,
  getStaffProfile,
  getAdminProfile,
  getAllStaff,
  updateStaff,
};
