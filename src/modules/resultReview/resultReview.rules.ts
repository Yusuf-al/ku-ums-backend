import {
  Prisma,
  TermRegistrationStatus,
} from "../../../generated/prisma/client";
import { ACTIVE_REGISTRATION_STATUSES } from "../../utils/termLifecycle";

/**
 * Enrollments that need a result: an active registration, or a finalized result.
 * A rejected registration also has an enrollment, which must not block a term.
 */
export const reviewableEnrollments = (
  termId: string,
  disciplineId?: string,
): Prisma.StudentTermEnrollmentWhereInput => ({
  termId,
  ...(disciplineId && { student: { disciplineId } }),
  OR: [
    {
      student: {
        termRegistrations: {
          some: {
            academicTermId: termId,
            status: { in: ACTIVE_REGISTRATION_STATUSES },
          },
        },
      },
    },
    { courseResults: { some: { isFinalized: true } } },
  ],
});

const reviewCourseSelect = {
  course: { select: { courseCode: true, title: true, credit: true } },
  instructors: {
    orderBy: [{ isLeadInstructor: "desc" }, { assignedAt: "asc" }],
    select: {
      isLeadInstructor: true,
      teacher: {
        select: {
          id: true,
          user: { select: { name: true, email: true, phone: true } },
        },
      },
    },
  },
} satisfies Prisma.OfferedCourseSelect;

/** Everything needed to show and judge one student's term results */
export const reviewSelect = (termId: string) =>
  ({
    id: true,
    studentId: true,
    reviewStatus: true,
    reviewedById: true,
    reviewedAt: true,
    reviewRemarks: true,
    resultPublishedAt: true,
    student: {
      select: {
        studentId: true,
        admissionSession: true,
        disciplineId: true,
        user: { select: { name: true } },
        termRegistrations: {
          where: {
            academicTermId: termId,
            status: { in: ACTIVE_REGISTRATION_STATUSES },
          },
          select: {
            status: true,
            academicYear: true,
            academicRegTerm: true,
            courses: {
              select: {
                offeredCourseId: true,
                offeredCourse: { select: reviewCourseSelect },
              },
            },
          },
        },
      },
    },
    courseResults: {
      select: {
        id: true,
        offeredCourseId: true,
        courseCode: true,
        courseTitle: true,
        courseCredit: true,
        finalExamMarks: true,
        autoAttendanceMarks: true,
        attendanceMarksOverride: true,
        totalMarks: true,
        gradePoint: true,
        letterGrade: true,
        creditsEarned: true,
        isFinalized: true,
        returnRemarks: true,
        offeredCourse: { select: reviewCourseSelect },
      },
    },
  }) satisfies Prisma.StudentTermEnrollmentSelect;

export type ReviewEnrollment = Prisma.StudentTermEnrollmentGetPayload<{
  select: ReturnType<typeof reviewSelect>;
}>;

/** Reasons why staff cannot approve this student yet */
export const getReviewBlockers = (enrollment: ReviewEnrollment): string[] => {
  const blockers: string[] = [];
  const registration = enrollment.student.termRegistrations[0];

  if (registration?.status === TermRegistrationStatus.PENDING) {
    blockers.push("Term registration is not approved yet");
  }

  const finalized = new Set(
    enrollment.courseResults
      .filter((r) => r.isFinalized && r.gradePoint !== null && r.letterGrade)
      .map((r) => r.offeredCourseId),
  );
  for (const { offeredCourseId, offeredCourse } of registration?.courses ??
    []) {
    if (!finalized.has(offeredCourseId)) {
      blockers.push(`${offeredCourse.course.courseCode} is not finalized`);
    }
  }

  if (!finalized.size && !blockers.length) {
    blockers.push("There is no finalized result");
  }

  return blockers;
};
